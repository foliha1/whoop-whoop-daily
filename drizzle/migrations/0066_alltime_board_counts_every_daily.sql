-- ============================================================================
-- All Time board, take two (Felix, 13 Dec 2026): count EVERY Daily, older
-- games included, so the board shows the same number players see on their
-- You page (their Whoop! Whoop! Score, from whoop_points_all: first result per
-- puzzle, same identity rules, same decay). Games before Daily tickets count
-- too ("highly unlikely there was any cheating").
-- Answers still never carry browser or user ids: rows are named by display
-- name and a short one-way key. Admin-hidden rows stay off the board.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_alltime_board(p_puzzle_number integer, p_visitor_id text)
RETURNS TABLE(rank_position integer, row_key text, display_name text, points numeric,
              days_played integer, is_me boolean, total_ranked integer)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_visitor text := public.caller_visitor(p_visitor_id);
  v_identity text;
BEGIN
  -- The caller's Whoop Points identity, resolved like get_whoop_points.
  IF auth.uid() IS NOT NULL THEN
    v_identity := auth.uid()::text;
  ELSIF v_visitor IS NOT NULL THEN
    SELECT coalesce(
      (SELECT min(lower(trim(d.email))) FROM public.daily_results d
        WHERE d.visitor_id = v_visitor AND d.user_id IS NULL
          AND nullif(trim(coalesce(d.email, '')), '') IS NOT NULL),
      (SELECT l.email FROM public.legacy_subscriber_links l WHERE l.visitor_id = v_visitor),
      v_visitor) INTO v_identity;
  END IF;

  RETURN QUERY
  WITH stamped AS (
    SELECT d.visitor_id, min(lower(trim(d.email))) AS email
    FROM public.daily_results d
    WHERE nullif(trim(coalesce(d.email, '')), '') IS NOT NULL
    GROUP BY d.visitor_id
  ),
  emails AS (
    SELECT s.visitor_id, s.email FROM stamped s
    UNION ALL
    SELECT l.visitor_id, l.email FROM public.legacy_subscriber_links l
    WHERE NOT EXISTS (SELECT 1 FROM stamped s WHERE s.visitor_id = l.visitor_id)
  ),
  -- Who each identity is, for its board name: a user id if any result has
  -- one, plus every browser it played on.
  who AS (
    SELECT coalesce(d.user_id::text, e.email, d.visitor_id) AS identity,
           (array_agg(d.user_id ORDER BY d.created_at DESC) FILTER (WHERE d.user_id IS NOT NULL))[1] AS user_id,
           array_agg(DISTINCT coalesce(d.user_id::text, d.visitor_id)) AS board_ids,
           array_agg(DISTINCT d.visitor_id) AS visitors
    FROM public.daily_results d
    LEFT JOIN emails e ON e.visitor_id = d.visitor_id
    GROUP BY 1
  ),
  b AS (
    SELECT a.identity, a.total AS points, a.games_played AS days, w.user_id, w.visitors
    FROM public.whoop_points_all(NULL) a
    JOIN who w ON w.identity = a.identity
    WHERE a.total > 0
      AND NOT EXISTS (
        SELECT 1 FROM public.board_hidden h
        WHERE h.row_key = public.board_row_key(a.identity)
           OR h.row_key = ANY (SELECT public.board_row_key(x) FROM unnest(w.board_ids) x)
      )
  ),
  ranked AS (
    SELECT b.*, (v_identity IS NOT NULL AND b.identity = v_identity) AS me,
           rank() OVER (ORDER BY b.points DESC)::integer AS pos,
           row_number() OVER (ORDER BY b.points DESC, b.days DESC, public.board_row_key(b.identity)) AS rn,
           count(*) OVER ()::integer AS total
    FROM b
  )
  SELECT k.pos, public.board_row_key(k.identity),
         -- Profile name when signed in, else the newest board name of any of their browsers.
         coalesce(
           (SELECT p.display_name FROM public.player_profiles p WHERE k.user_id IS NOT NULL AND p.user_id = k.user_id),
           (SELECT n.display_name FROM public.board_names n WHERE n.visitor_id = ANY (k.visitors) ORDER BY n.updated_at DESC LIMIT 1)
         ),
         k.points, k.days, k.me, k.total
  FROM ranked k
  WHERE k.rn <= 20 OR k.me
  ORDER BY k.rn;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_alltime_board(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_alltime_board(integer, text) TO anon, authenticated, service_role;
