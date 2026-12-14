-- Apply the pending GitHub function update verbatim below.
-- ============================================================================
-- Level badges and level counts (Felix, 14 Dec 2026): get_daily_results now
-- also returns study_level (study / look / blink = Relaxed / Focused / Intense),
-- so the app can count how often a player has played each level and award the
-- Intense Clean Run and All Three Levels badges.
--
-- Read-only change: same rows, same order, same identity rules, one more column.
-- The return type changes, so the function is dropped and created again.
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_daily_results(text);

CREATE FUNCTION public.get_daily_results(p_visitor_id text)
 RETURNS TABLE(puzzle_number integer, puzzle_date date, rounds_solved integer, total_misses integer, peek_used boolean, round_events jsonb, elapsed_ms integer, created_at timestamp with time zone, study_level text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ON (r.puzzle_number)
         r.puzzle_number, r.puzzle_date, r.rounds_solved, r.total_misses,
         r.peek_used, r.round_events, r.elapsed_ms, r.created_at, r.study_level
  FROM public.daily_results r
  WHERE (r.visitor_id = public.caller_visitor(p_visitor_id)
         AND (r.user_id IS NULL OR r.user_id = auth.uid()))
     OR (auth.uid() IS NOT NULL AND r.user_id = auth.uid())
  ORDER BY r.puzzle_number ASC, r.created_at ASC, r.id ASC;
$function$;

REVOKE ALL ON FUNCTION public.get_daily_results(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_daily_results(text) TO anon, authenticated, service_role;
