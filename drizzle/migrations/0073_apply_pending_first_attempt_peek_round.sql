-- Apply the pending GitHub migration to the live database.
-- ============================================================================
-- Peek round on restored Daily results (Felix, 15 Dec 2026).
--
-- daily_results stores whether Peek was used but not in which round. When a
-- result is read back from the server (another device, after signing in, or
-- after this browser's copy is gone), the app had no round to put the eyes
-- on, so the results screen and share card showed no Peek while the
-- leaderboard did.
--
-- The round is already recorded by the player's own peek_used event
-- (daily_events.props.round, same visitor and puzzle). get_first_attempt now
-- returns it as peek_round: null when Peek was not used or no event exists.
--
-- Read-only change: same rows, same order, same identity rules, one more
-- column. The return type changes, so the function is dropped and created
-- again. save_daily_result is untouched.
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_first_attempt(text, integer);

CREATE FUNCTION public.get_first_attempt(p_visitor_id text, p_puzzle_number integer)
 RETURNS TABLE(is_mine boolean, puzzle_number integer, puzzle_date date, rounds_solved integer, total_misses integer, peek_used boolean, round_events jsonb, elapsed_ms integer, created_at timestamp with time zone, study_level text, peek_round integer)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (r.visitor_id = public.caller_visitor(p_visitor_id)), r.puzzle_number, r.puzzle_date,
         r.rounds_solved, r.total_misses, r.peek_used, r.round_events, r.elapsed_ms, r.created_at, r.study_level,
         CASE WHEN r.peek_used THEN (
           SELECT (e.props ->> 'round')::integer
           FROM public.daily_events e
           WHERE e.visitor_id = r.visitor_id
             AND e.puzzle_number = r.puzzle_number
             AND e.event = 'peek_used'
             AND e.props ->> 'round' IN ('1', '2', '3')
           ORDER BY e.created_at ASC
           LIMIT 1
         ) END
  FROM public.daily_results r
  WHERE r.puzzle_number = p_puzzle_number
    AND ((r.visitor_id = public.caller_visitor(p_visitor_id)
          AND (r.user_id IS NULL OR r.user_id = auth.uid()))
         OR (auth.uid() IS NOT NULL AND r.user_id = auth.uid()))
  ORDER BY r.created_at ASC, r.id ASC
  LIMIT 1
$function$;

REVOKE ALL ON FUNCTION public.get_first_attempt(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_first_attempt(text, integer) TO anon, authenticated, service_role;
