-- ============================================================================
-- All Time board (Felix, 13 Dec 2026): Whoop Points earned on every ticketed
-- Daily result, summed per player. Same trust rules as Today and This week
-- (board_rows: first result per puzzle, ticketed, server time floor, hidden
-- rows left out). Results from before Daily tickets existed (early Dec 2026)
-- carry no ticket, so they do not count here. Top 20 plus the caller.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_alltime_board(p_puzzle_number integer, p_visitor_id text)
RETURNS TABLE(rank_position integer, row_key text, display_name text, points numeric,
              days_played integer, is_me boolean, total_ranked integer)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH b AS (
    SELECT r.identity, max(r.visitor_id) AS visitor_id, max(r.user_id::text)::uuid AS user_id,
           sum(r.game_points) AS points, count(*)::integer AS days
    FROM public.board_rows(1, greatest(p_puzzle_number, 1)) r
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
         k.points, k.days, k.me, k.total
  FROM ranked k
  WHERE k.rn <= 20 OR k.me
  ORDER BY k.rn
$function$;
REVOKE ALL ON FUNCTION public.get_alltime_board(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_alltime_board(integer, text) TO anon, authenticated, service_role;
