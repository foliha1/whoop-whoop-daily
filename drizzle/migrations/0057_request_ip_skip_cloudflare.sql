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
  IF v_ip = '' THEN
    v_ip := btrim(coalesce(v_h ->> 'cf-connecting-ip', ''));
  END IF;
  IF v_ip = '' THEN
    RETURN 'unknown';
  END IF;
  RETURN left(v_ip, 64);
END;
$function$;