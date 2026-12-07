-- Daily scores were being thrown away with "rate_limit_ip".
--
-- Since 5 Dec 2026 nearly every request reaches the database through the
-- Lovable Cloud proxy, and the only addresses in its headers are Cloudflare
-- hops (mostly 2a06:98c0:3600::103). request_ip() fell back to that hop, so
-- every player in the world shared ONE per-address key. Daily results allow
-- 40 a day per address, so from the 41st player each day every score was
-- refused and the player saw 0 points (23 players on #117-#119).
--
-- Fix: when no real client address can be found, request_ip() returns the
-- marker 'edge' instead of a Cloudflare hop, and rl_hit() still counts 'edge'
-- (so the admin can see the volume) but never refuses on it. Per-browser,
-- per-account and run-ticket checks are unchanged. A real client address
-- still gets the normal per-address limit.
--
-- rl_hit also records, once per day, the NAMES (never values) of address-like
-- headers that arrive on 'edge' requests, under write_limits bucket
-- 'edge_ip_headers', so a later change can pick the right header.

CREATE OR REPLACE FUNCTION public.request_ip()
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_h jsonb;
  v_parts text[];
  v_ip text := '';
  v_cand text;
  v_addr inet;
  i integer;
  c_cf constant inet[] := ARRAY[
    '173.245.48.0/20','103.21.244.0/22','103.22.200.0/22','103.31.4.0/22',
    '141.101.64.0/18','108.162.192.0/18','190.93.240.0/20','188.114.96.0/20',
    '197.234.240.0/22','198.41.128.0/17','162.158.0.0/15','104.16.0.0/13',
    '104.24.0.0/14','172.64.0.0/13','131.0.72.0/22',
    '2400:cb00::/32','2606:4700::/32','2803:f800::/32','2405:b500::/32',
    '2405:8100::/32','2a06:98c0::/29','2c0f:f248::/32']::inet[];
BEGIN
  BEGIN
    v_h := nullif(current_setting('request.headers', true), '')::jsonb;
  EXCEPTION WHEN others THEN
    v_h := NULL;
  END;
  IF v_h IS NULL THEN
    RETURN 'unknown';
  END IF;
  -- Walk x-forwarded-for from the right (entries added by our own edge) and
  -- take the first address that is not a Cloudflare hop. Entries further left
  -- are whatever the caller sent, so they are never reached past a real one.
  v_parts := string_to_array(coalesce(v_h ->> 'x-forwarded-for', ''), ',');
  IF v_parts IS NOT NULL THEN
    FOR i IN REVERSE coalesce(array_length(v_parts, 1), 0)..1 LOOP
      v_cand := btrim(v_parts[i]);
      CONTINUE WHEN v_cand = '';
      BEGIN
        v_addr := v_cand::inet;
      EXCEPTION WHEN others THEN
        EXIT;
      END;
      IF NOT EXISTS (SELECT 1 FROM unnest(c_cf) n WHERE n >>= v_addr) THEN
        v_ip := host(v_addr);
        EXIT;
      END IF;
    END LOOP;
  END IF;
  -- cf-connecting-ip counts only when it is not itself a Cloudflare address
  -- (behind the Lovable proxy it is the proxy's own Worker egress).
  IF v_ip = '' THEN
    v_cand := btrim(coalesce(v_h ->> 'cf-connecting-ip', ''));
    IF v_cand <> '' THEN
      BEGIN
        v_addr := v_cand::inet;
        IF NOT EXISTS (SELECT 1 FROM unnest(c_cf) n WHERE n >>= v_addr) THEN
          v_ip := host(v_addr);
        END IF;
      EXCEPTION WHEN others THEN
        NULL;
      END;
    END IF;
  END IF;
  IF v_ip = '' THEN
    -- Shared proxy: no address that tells players apart.
    RETURN 'edge';
  END IF;
  RETURN left(v_ip, 64);
END;
$function$;

CREATE OR REPLACE FUNCTION public.rl_hit(p_bucket text, p_key text, p_max integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_key text := left(coalesce(nullif(btrim(p_key), ''), 'unknown'), 128);
  v_count integer;
  v_hdr text;
BEGIN
  INSERT INTO public.write_limits (bucket, key, day, count)
  VALUES (p_bucket, v_key, (now() AT TIME ZONE 'utc')::date, 1)
  ON CONFLICT (bucket, key, day)
  DO UPDATE SET count = public.write_limits.count + 1, updated_at = now()
  RETURNING count INTO v_count;

  -- 'edge' = every player behind the shared proxy (see request_ip): counted,
  -- never refused, so one busy day can't lock everyone out.
  IF v_key = 'edge' THEN
    IF v_count = 1 THEN
      BEGIN
        SELECT string_agg(k, ',' ORDER BY k) INTO v_hdr
          FROM jsonb_object_keys(nullif(current_setting('request.headers', true), '')::jsonb) k
         WHERE k ILIKE '%ip%' OR k ILIKE '%forward%' OR k = 'via' OR k ILIKE '%client%';
        INSERT INTO public.write_limits (bucket, key, day, count)
        VALUES ('edge_ip_headers', left(coalesce(v_hdr, '(none)'), 128),
                (now() AT TIME ZONE 'utc')::date, 1)
        ON CONFLICT (bucket, key, day) DO NOTHING;
      EXCEPTION WHEN others THEN
        NULL;
      END;
    END IF;
    RETURN true;
  END IF;
  RETURN v_count <= greatest(coalesce(p_max, 1), 1);
END;
$function$;
