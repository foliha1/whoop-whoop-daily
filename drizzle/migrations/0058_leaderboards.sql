-- ============================================================================
-- Public leaderboards: Today (one Daily puzzle) and This week (Whoop Points
-- earned Monday to Sunday).
--
-- Trust rules (see docs/leaderboards.md):
--   * Only results that carry a Daily run ticket rank. Results without one
--     still count for streaks and Whoop Points, just not for ranks.
--   * Time on the Today board is server time: ticket start to save. The phone's
--     own clock is never ranked.
--   * A run faster than its level's study window plus 8 s never ranks.
--   * One result per player per puzzle (the first), as everywhere else.
--   * Admins can hide a row (board_hidden). Hidden rows vanish for everyone,
--     including the hidden player.
--   * Answers never carry browser ids or user ids: a row is named by its
--     display name and a short one-way key (row_key).
-- ============================================================================

-- Names for players who are not signed in. Signed-in players use
-- player_profiles, as everywhere else.
CREATE TABLE IF NOT EXISTS public.board_names (
  visitor_id text PRIMARY KEY,
  display_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.board_names ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.board_names FROM PUBLIC, anon, authenticated;

-- Rows an admin pulled off the boards, by row_key.
CREATE TABLE IF NOT EXISTS public.board_hidden (
  row_key text PRIMARY KEY,
  hidden_at timestamptz NOT NULL DEFAULT now(),
  hidden_by text
);
ALTER TABLE public.board_hidden ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.board_hidden FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS daily_results_puzzle_idx
  ON public.daily_results USING btree (puzzle_number, created_at);

-- Short one-way key for a board identity (a user id or a browser id).
CREATE OR REPLACE FUNCTION public.board_row_key(p_identity text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT left(md5('ww-board:' || coalesce(p_identity, '')), 10)
$function$;
REVOKE ALL ON FUNCTION public.board_row_key(text) FROM PUBLIC, anon, authenticated;

-- Study window per level, in ms (mirrors src/lib/studyLevels.ts).
CREATE OR REPLACE FUNCTION public.board_study_ms(p_level text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE coalesce(p_level, 'look')
    WHEN 'blink' THEN 5000
    WHEN 'glance' THEN 6000
    WHEN 'study' THEN 15000
    ELSE 10000
  END
$function$;
REVOKE ALL ON FUNCTION public.board_study_ms(text) FROM PUBLIC, anon, authenticated;

-- Harder levels rank above easier ones at equal rounds, misses and Peek.
CREATE OR REPLACE FUNCTION public.board_level_rank(p_level text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE coalesce(p_level, 'look')
    WHEN 'blink' THEN 3
    WHEN 'glance' THEN 2
    WHEN 'study' THEN 0
    ELSE 1
  END
$function$;
REVOKE ALL ON FUNCTION public.board_level_rank(text) FROM PUBLIC, anon, authenticated;

-- Every ticketed first result that may rank, with its identity and server time.
-- Callers filter by puzzle number.
CREATE OR REPLACE FUNCTION public.board_rows(p_from integer, p_to integer)
RETURNS TABLE(identity text, visitor_id text, user_id uuid, puzzle_number integer,
              rounds_solved integer, total_misses integer, peek_used boolean,
              study_level text, server_ms integer, game_points numeric)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT x.identity, x.visitor_id, x.user_id, x.puzzle_number, x.rounds_solved,
         x.total_misses, x.peek_used, x.study_level, x.server_ms, x.game_points
  FROM (
    SELECT DISTINCT ON (coalesce(d.user_id::text, d.visitor_id), d.puzzle_number)
           coalesce(d.user_id::text, d.visitor_id) AS identity,
           d.visitor_id, d.user_id, d.puzzle_number, d.rounds_solved, d.total_misses,
           coalesce(d.peek_used, false) AS peek_used,
           coalesce(d.study_level, 'look') AS study_level,
           CASE WHEN r.id IS NULL THEN NULL
                ELSE (extract(epoch FROM (d.created_at - r.started_at)) * 1000)::integer END AS server_ms,
           (public.whoop_points_game(d.round_events, d.rounds_solved, d.total_misses, d.peek_used)
             + public.whoop_points_study_bonus(d.study_level, d.rounds_solved))::numeric AS game_points
    FROM public.daily_results d
    LEFT JOIN public.daily_runs r
      ON r.id = d.run_id AND r.puzzle_number = d.puzzle_number
    WHERE d.puzzle_number BETWEEN p_from AND p_to
    ORDER BY coalesce(d.user_id::text, d.visitor_id), d.puzzle_number, d.created_at ASC, d.id ASC
  ) x
  WHERE x.server_ms IS NOT NULL
    AND x.server_ms >= public.board_study_ms(x.study_level) + 8000
    AND NOT EXISTS (SELECT 1 FROM public.board_hidden h WHERE h.row_key = public.board_row_key(x.identity));
$function$;
REVOKE ALL ON FUNCTION public.board_rows(integer, integer) FROM PUBLIC, anon, authenticated;

-- The name a board shows for an identity; NULL when the player has none yet.
CREATE OR REPLACE FUNCTION public.board_name_for(p_user_id uuid, p_visitor_id text)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT coalesce(
    (SELECT p.display_name FROM public.player_profiles p WHERE p_user_id IS NOT NULL AND p.user_id = p_user_id),
    (SELECT b.display_name FROM public.board_names b WHERE p_user_id IS NULL AND b.visitor_id = p_visitor_id)
  )
$function$;
REVOKE ALL ON FUNCTION public.board_name_for(uuid, text) FROM PUBLIC, anon, authenticated;

-- Is this board identity the caller?
CREATE OR REPLACE FUNCTION public.board_is_me(p_identity text, p_visitor_id text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NOT NULL AND p_identity = auth.uid()::text)
      OR (p_identity = public.caller_visitor(p_visitor_id))
$function$;
REVOKE ALL ON FUNCTION public.board_is_me(text, text) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Today: top 50 for one puzzle, plus the caller's own row when outside it.
-- Ranked by rounds solved, fewest misses, no Peek, harder level, then server
-- time. Exact ties share a rank.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_daily_board(p_puzzle_number integer, p_visitor_id text)
RETURNS TABLE(rank_position integer, row_key text, display_name text,
              rounds_solved integer, total_misses integer, peek_used boolean,
              study_level text, server_ms integer, is_me boolean, total_ranked integer)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH b AS (
    SELECT r.*, public.board_is_me(r.identity, p_visitor_id) AS me
    FROM public.board_rows(p_puzzle_number, p_puzzle_number) r
  ),
  ranked AS (
    SELECT b.*,
           rank() OVER (ORDER BY b.rounds_solved DESC, b.total_misses ASC, b.peek_used ASC,
                                 public.board_level_rank(b.study_level) DESC, b.server_ms ASC)::integer AS pos,
           row_number() OVER (ORDER BY b.rounds_solved DESC, b.total_misses ASC, b.peek_used ASC,
                                       public.board_level_rank(b.study_level) DESC, b.server_ms ASC,
                                       public.board_row_key(b.identity)) AS rn,
           count(*) OVER ()::integer AS total
    FROM b
  )
  SELECT k.pos, public.board_row_key(k.identity), public.board_name_for(k.user_id, k.visitor_id),
         k.rounds_solved, k.total_misses, k.peek_used, k.study_level, k.server_ms, k.me, k.total
  FROM ranked k
  WHERE k.rn <= 50 OR k.me
  ORDER BY k.rn
$function$;
REVOKE ALL ON FUNCTION public.get_daily_board(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_daily_board(integer, text) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- This week: Whoop Points earned on ticketed results, Monday to Sunday of the
-- week that holds p_puzzle_number (puzzle #1 = 2026-08-11). Top 50 plus the
-- caller. Equal points share a rank.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_weekly_board(p_puzzle_number integer, p_visitor_id text)
RETURNS TABLE(rank_position integer, row_key text, display_name text, points numeric,
              days_played integer, is_me boolean, total_ranked integer, week_start date)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH w AS (
    SELECT date_trunc('week', (date '2026-08-11' + (greatest(p_puzzle_number, 1) - 1)))::date AS start
  ),
  nums AS (
    SELECT w.start, (w.start - date '2026-08-11') + 1 AS first_num FROM w
  ),
  b AS (
    SELECT r.identity, max(r.visitor_id) AS visitor_id, max(r.user_id::text)::uuid AS user_id,
           sum(r.game_points) AS points, count(*)::integer AS days
    FROM nums, public.board_rows(nums.first_num, nums.first_num + 6) r
    GROUP BY r.identity
  ),
  ranked AS (
    SELECT b.*, public.board_is_me(b.identity, p_visitor_id) AS me,
           rank() OVER (ORDER BY b.points DESC)::integer AS pos,
           row_number() OVER (ORDER BY b.points DESC, b.days DESC, public.board_row_key(b.identity)) AS rn,
           count(*) OVER ()::integer AS total
    FROM b
  )
  SELECT k.pos, public.board_row_key(k.identity), public.board_name_for(k.user_id, k.visitor_id),
         k.points, k.days, k.me, k.total, (SELECT start FROM nums)
  FROM ranked k
  WHERE k.rn <= 50 OR k.me
  ORDER BY k.rn
$function$;
REVOKE ALL ON FUNCTION public.get_weekly_board(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_weekly_board(integer, text) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- A board name for a player who is not signed in. Only players with a saved
-- Daily result may set one. Signed-in players keep using set_my_display_name.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_board_name(p_visitor_id text, p_display_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_visitor text := public.caller_visitor(p_visitor_id);
  v_name text := regexp_replace(btrim(normalize(coalesce(p_display_name, ''), NFKC)), '[[:space:]]+', ' ', 'g');
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RETURN public.set_my_display_name(v_name);
  END IF;
  IF v_visitor IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.daily_results d WHERE d.visitor_id = v_visitor) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT public.display_name_allowed(v_name) THEN
    RAISE EXCEPTION 'display_name_rejected' USING ERRCODE = '22023';
  END IF;
  -- Unchanged names are free; changes are capped per browser and per address.
  IF EXISTS (SELECT 1 FROM public.board_names b WHERE b.visitor_id = v_visitor AND b.display_name = v_name) THEN
    RETURN v_name;
  END IF;
  IF NOT public.rl_hit('board_name_visitor', v_visitor, 10)
     OR NOT public.rl_hit('board_name_ip', public.request_ip(), 60) THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = '54000';
  END IF;
  INSERT INTO public.board_names (visitor_id, display_name, updated_at)
  VALUES (v_visitor, v_name, now())
  ON CONFLICT (visitor_id) DO UPDATE SET display_name = EXCLUDED.display_name, updated_at = now();
  RETURN v_name;
END;
$function$;
REVOKE ALL ON FUNCTION public.set_board_name(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_board_name(text, text) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Admin: hide or show a board row by its row_key.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_board_hidden(p_row_key text, p_hidden boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_row_key IS NULL OR p_row_key !~ '^[0-9a-f]{10}$' THEN RETURN false; END IF;
  IF p_hidden THEN
    INSERT INTO public.board_hidden (row_key, hidden_by)
    VALUES (p_row_key, lower(coalesce(auth.jwt() ->> 'email', '')))
    ON CONFLICT (row_key) DO NOTHING;
  ELSE
    DELETE FROM public.board_hidden WHERE row_key = p_row_key;
  END IF;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_set_board_hidden(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_board_hidden(text, boolean) TO authenticated, service_role;
