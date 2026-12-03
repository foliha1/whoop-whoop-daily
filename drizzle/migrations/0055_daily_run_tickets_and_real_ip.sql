-- Security pass 3 (bots and AI agents), 3 Dec 2026.
--
-- 1. request_ip(): read the RIGHTMOST x-forwarded-for entry. The leftmost one
--    is whatever the caller sends: a test on 3 Dec 2026 sent
--    "X-Forwarded-For: 198.51.100.77" from a browser and that address became
--    the rate-limit key. Supabase's edge appends the real address at the end,
--    so the last entry is the one a caller cannot choose. Every per-address
--    limit (Daily results, events, tables, Solo, timing) goes through here.
--
-- 2. Daily run tickets. Start asks the server for a ticket (start_daily_run);
--    the result names it (save_daily_result p_run_id). A ticket ties a result
--    to a real start time, the same browser and the same puzzle, and its
--    clock must cover the thinking clock the client reports. Tickets cost
--    per-address budget, so a script can no longer post results for free.
--    Results WITHOUT a ticket are still accepted while daily_ticket_required()
--    is false, so the published app (which sends none) keeps working. Flip it
--    after publish: docs/post-publish-daily-tickets.md.

CREATE OR REPLACE FUNCTION public.request_ip()
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_h jsonb;
  v_xff text;
  v_parts text[];
  v_ip text := '';
BEGIN
  BEGIN
    v_h := nullif(current_setting('request.headers', true), '')::jsonb;
  EXCEPTION WHEN others THEN
    v_h := NULL;
  END;
  IF v_h IS NULL THEN
    RETURN 'unknown';
  END IF;
  v_xff := coalesce(v_h ->> 'x-forwarded-for', '');
  IF v_xff <> '' THEN
    v_parts := string_to_array(v_xff, ',');
    v_ip := btrim(v_parts[array_length(v_parts, 1)]);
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

-- ---------------------------------------------------------------------------
-- Daily run tickets
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.daily_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL,
  user_id uuid,
  puzzle_number integer NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS daily_runs_visitor_puzzle_idx ON public.daily_runs (visitor_id, puzzle_number);
ALTER TABLE public.daily_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.daily_runs FROM PUBLIC, anon, authenticated;

ALTER TABLE public.daily_results ADD COLUMN IF NOT EXISTS run_id uuid;

-- The enforcement switch. false = tickets are checked when sent, results
-- without one still save. Post-publish step: replace the body with `true`.
CREATE OR REPLACE FUNCTION public.daily_ticket_required()
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$ SELECT false $function$;
REVOKE ALL ON FUNCTION public.daily_ticket_required() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_daily_run(p_visitor_id text, p_puzzle_number integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- A real player starts one run a day (a few with retries and new tabs).
  c_per_visitor_per_day constant integer := 10;
  c_per_ip_per_day constant integer := 40;
  v_visitor text := public.caller_visitor(p_visitor_id);
  v_today integer := ((now() AT TIME ZONE 'utc')::date - date '2026-08-11') + 1;
  v_id uuid;
BEGIN
  IF v_visitor IS NULL OR p_puzzle_number IS NULL THEN RETURN NULL; END IF;
  -- Local dates run one day either side of UTC.
  IF p_puzzle_number < v_today - 1 OR p_puzzle_number > v_today + 1 THEN RETURN NULL; END IF;
  -- One ticket per browser per puzzle: a second Start (new tab, reload) gets
  -- the first ticket back, so the clock can't be restarted.
  SELECT r.id INTO v_id FROM public.daily_runs r
   WHERE r.visitor_id = v_visitor AND r.puzzle_number = p_puzzle_number
   ORDER BY r.started_at ASC LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  IF NOT public.rl_hit('daily_run_visitor', v_visitor, c_per_visitor_per_day) THEN RETURN NULL; END IF;
  IF NOT public.rl_hit('daily_run_ip', public.request_ip(), c_per_ip_per_day) THEN RETURN NULL; END IF;
  INSERT INTO public.daily_runs (visitor_id, user_id, puzzle_number)
  VALUES (v_visitor, auth.uid(), p_puzzle_number)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.start_daily_run(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_daily_run(text, integer) TO anon, authenticated, service_role;

-- Why a ticket does not fit, or NULL when it does.
CREATE OR REPLACE FUNCTION public.daily_ticket_reject_reason(
  p_run_id uuid, p_visitor text, p_puzzle_number integer,
  p_rounds_solved integer, p_elapsed_ms integer)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- Fastest real finished run in the 30 days before 3 Dec 2026: 16.4 s from
  -- Start to finish. A result with any solved round must be at least this old.
  c_min_wall_ms constant integer := 10000;
  -- Network and clock slack between the client's thinking clock and ours.
  c_slack_ms constant integer := 5000;
  c_max_age constant interval := interval '36 hours';
  r public.daily_runs%ROWTYPE;
  v_wall_ms bigint;
BEGIN
  IF p_run_id IS NULL THEN
    RETURN CASE WHEN public.daily_ticket_required() THEN 'no_ticket' ELSE NULL END;
  END IF;
  SELECT * INTO r FROM public.daily_runs WHERE id = p_run_id;
  IF NOT FOUND THEN RETURN 'ticket_unknown'; END IF;
  IF r.visitor_id <> p_visitor THEN RETURN 'ticket_other_browser'; END IF;
  IF r.puzzle_number <> p_puzzle_number THEN RETURN 'ticket_other_puzzle'; END IF;
  IF now() - r.started_at > c_max_age THEN RETURN 'ticket_expired'; END IF;
  v_wall_ms := (EXTRACT(EPOCH FROM (now() - r.started_at)) * 1000)::bigint;
  IF coalesce(p_rounds_solved, 0) > 0 AND v_wall_ms < c_min_wall_ms THEN RETURN 'ticket_too_fast'; END IF;
  IF coalesce(p_elapsed_ms, 0) > v_wall_ms + c_slack_ms THEN RETURN 'ticket_clock_mismatch'; END IF;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.daily_ticket_reject_reason(uuid, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;

-- save_daily_result gains p_run_id (defaulted, so today's published app,
-- which sends nine arguments, still resolves to this function).
DROP FUNCTION IF EXISTS public.save_daily_result(text, integer, date, integer, integer, boolean, jsonb, integer, text);

CREATE FUNCTION public.save_daily_result(p_visitor_id text, p_puzzle_number integer, p_puzzle_date date, p_rounds_solved integer, p_total_misses integer, p_peek_used boolean, p_round_events jsonb, p_elapsed_ms integer, p_study_level text DEFAULT 'look', p_run_id uuid DEFAULT NULL)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c_per_visitor_per_day constant integer := 10;
  c_per_ip_per_day constant integer := 40;
  v_visitor text := left(btrim(coalesce(p_visitor_id, '')), 100);
  v_date date := coalesce(p_puzzle_date, (now() AT TIME ZONE 'utc')::date);
  v_uid uuid := auth.uid();
  v_email text := public.session_email();
  v_level text := CASE WHEN p_study_level IN ('blink','glance','look','study') THEN p_study_level ELSE 'look' END;
  v_emails text[];
  v_reason text;
BEGIN
  IF length(v_visitor) = 0 THEN RETURN false; END IF;

  v_reason := public.daily_result_reject_reason(
    p_puzzle_number, v_date, p_rounds_solved, p_total_misses, p_round_events, p_elapsed_ms);
  IF v_reason IS NULL THEN
    v_reason := public.daily_ticket_reject_reason(
      p_run_id, v_visitor, p_puzzle_number, p_rounds_solved, p_elapsed_ms);
  END IF;
  IF v_reason IS NOT NULL THEN
    INSERT INTO public.daily_events (visitor_id, event, puzzle_number, props)
    VALUES (v_visitor, 'result_rejected', p_puzzle_number,
            jsonb_build_object('reason', v_reason, 'elapsed_ms', p_elapsed_ms));
    RETURN false;
  END IF;

  IF v_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.player_devices pd WHERE pd.visitor_id = v_visitor AND pd.user_id <> v_uid
  ) THEN
    INSERT INTO public.daily_events (visitor_id, event, puzzle_number, props)
    VALUES (v_visitor, 'result_rejected', p_puzzle_number, jsonb_build_object('reason', 'visitor_owned_elsewhere'));
    RETURN false;
  END IF;

  IF v_uid IS NULL AND EXISTS (
    SELECT 1 FROM public.player_devices pd WHERE pd.visitor_id = v_visitor
  ) THEN
    INSERT INTO public.daily_events (visitor_id, event, puzzle_number, props)
    VALUES (v_visitor, 'result_rejected', p_puzzle_number, jsonb_build_object('reason', 'visitor_linked_needs_session'));
    RETURN false;
  END IF;

  SELECT array_agg(DISTINCT e) INTO v_emails FROM (
    SELECT v_email AS e
    UNION SELECT s.email FROM public.daily_subscribers s WHERE s.visitor_id = v_visitor
          AND s.created_at < timestamptz '2026-09-24 13:30:00+00'
    UNION SELECT lower(btrim(r.email)) FROM public.daily_results r
          WHERE r.visitor_id = v_visitor AND r.email IS NOT NULL
  ) x WHERE e IS NOT NULL;

  IF EXISTS (
    SELECT 1 FROM public.daily_results r
    WHERE r.puzzle_number = p_puzzle_number AND r.visitor_id <> v_visitor
      AND ((v_uid IS NOT NULL AND (r.user_id = v_uid OR r.visitor_id IN (SELECT pd.visitor_id FROM public.player_devices pd WHERE pd.user_id = v_uid)))
           OR (v_emails IS NOT NULL AND (r.email = ANY (v_emails)
               OR r.visitor_id IN (SELECT s.visitor_id FROM public.daily_subscribers s
                                   WHERE s.email = ANY (v_emails) AND s.created_at < timestamptz '2026-09-24 13:30:00+00'))))
  ) THEN
    INSERT INTO public.daily_events (visitor_id, event, puzzle_number, props)
    VALUES (v_visitor, 'result_rejected', p_puzzle_number,
            jsonb_build_object('reason', 'duplicate_attempt'));
    RETURN false;
  END IF;

  IF NOT public.rl_hit('daily_result_visitor', v_visitor, c_per_visitor_per_day) THEN
    INSERT INTO public.daily_events (visitor_id, event, puzzle_number, props)
    VALUES (v_visitor, 'result_rejected', p_puzzle_number, jsonb_build_object('reason', 'rate_limit_visitor'));
    RETURN false;
  END IF;
  IF NOT public.rl_hit('daily_result_ip', public.request_ip(), c_per_ip_per_day) THEN
    INSERT INTO public.daily_events (visitor_id, event, puzzle_number, props)
    VALUES (v_visitor, 'result_rejected', p_puzzle_number, jsonb_build_object('reason', 'rate_limit_ip'));
    RETURN false;
  END IF;

  INSERT INTO public.daily_results (
    visitor_id, puzzle_number, puzzle_date, rounds_solved,
    total_misses, peek_used, round_events, elapsed_ms, email, user_id, study_level, run_id
  ) VALUES (
    v_visitor, p_puzzle_number, v_date, p_rounds_solved, p_total_misses,
    coalesce(p_peek_used, false), p_round_events, p_elapsed_ms, v_email, v_uid, v_level, p_run_id
  )
  ON CONFLICT (visitor_id, puzzle_number) DO NOTHING;
  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_daily_result(text, integer, date, integer, integer, boolean, jsonb, integer, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_daily_result(text, integer, date, integer, integer, boolean, jsonb, integer, text, uuid) TO anon, authenticated, service_role;
