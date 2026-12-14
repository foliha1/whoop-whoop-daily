-- ============================================================================
-- Daily Archive replays follow the account (Felix, 14 Dec 2026): the archive
-- calendar showed different "played" days on desktop and phone, because
-- archive replays were kept only on the device. The archive already needs a
-- sign-in, so each replay's marks are now kept on the account too.
--
-- Still practice only: this table feeds nothing but the archive calendar.
-- No score, streak, leaderboard, badge or Whoop Points reads it.
-- One row per player per puzzle, the best replay kept (most solved, then
-- fewest misses). Only the signed-in owner can read or write their rows.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.archive_replays (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  puzzle_number integer NOT NULL CHECK (puzzle_number >= 1),
  rounds_solved integer NOT NULL CHECK (rounds_solved BETWEEN 0 AND 3),
  total_misses integer NOT NULL CHECK (total_misses BETWEEN 0 AND 999),
  round_events jsonb,
  peek_round integer CHECK (peek_round IS NULL OR peek_round BETWEEN 1 AND 3),
  played_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, puzzle_number)
);

ALTER TABLE public.archive_replays ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.archive_replays FROM anon, authenticated;

-- Save one replay; keeps the better of the stored and the new one.
CREATE OR REPLACE FUNCTION public.save_archive_replay(
  p_puzzle_number integer,
  p_rounds_solved integer,
  p_total_misses integer,
  p_round_events jsonb,
  p_peek_round integer,
  p_played_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_launch date := date '2026-08-11';
BEGIN
  IF v_user IS NULL THEN RETURN false; END IF;
  -- Past puzzles only (1 .. yesterday, with a day of slack for time zones).
  IF p_puzzle_number IS NULL OR p_puzzle_number < 1
     OR p_puzzle_number > (current_date - v_launch) + 1 THEN
    RETURN false;
  END IF;
  IF p_round_events IS NOT NULL AND (jsonb_typeof(p_round_events) <> 'array' OR length(p_round_events::text) > 4000) THEN
    p_round_events := NULL;
  END IF;

  INSERT INTO public.archive_replays AS a
    (user_id, puzzle_number, rounds_solved, total_misses, round_events, peek_round, played_at)
  VALUES (v_user, p_puzzle_number,
          greatest(0, least(3, coalesce(p_rounds_solved, 0))),
          greatest(0, least(999, coalesce(p_total_misses, 0))),
          p_round_events,
          CASE WHEN p_peek_round BETWEEN 1 AND 3 THEN p_peek_round END,
          least(now(), coalesce(p_played_at, now())))
  ON CONFLICT (user_id, puzzle_number) DO UPDATE SET
    rounds_solved = CASE WHEN EXCLUDED.rounds_solved > a.rounds_solved
                          OR (EXCLUDED.rounds_solved = a.rounds_solved AND EXCLUDED.total_misses <= a.total_misses)
                         THEN EXCLUDED.rounds_solved ELSE a.rounds_solved END,
    total_misses  = CASE WHEN EXCLUDED.rounds_solved > a.rounds_solved
                          OR (EXCLUDED.rounds_solved = a.rounds_solved AND EXCLUDED.total_misses <= a.total_misses)
                         THEN EXCLUDED.total_misses ELSE a.total_misses END,
    round_events  = CASE WHEN EXCLUDED.rounds_solved > a.rounds_solved
                          OR (EXCLUDED.rounds_solved = a.rounds_solved AND EXCLUDED.total_misses <= a.total_misses)
                         THEN EXCLUDED.round_events ELSE a.round_events END,
    peek_round    = CASE WHEN EXCLUDED.rounds_solved > a.rounds_solved
                          OR (EXCLUDED.rounds_solved = a.rounds_solved AND EXCLUDED.total_misses <= a.total_misses)
                         THEN EXCLUDED.peek_round ELSE a.peek_round END,
    played_at     = greatest(a.played_at, EXCLUDED.played_at);
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.save_archive_replay(integer, integer, integer, jsonb, integer, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_archive_replay(integer, integer, integer, jsonb, integer, timestamptz) TO authenticated, service_role;

-- The signed-in player's archive replays, for the calendar.
CREATE OR REPLACE FUNCTION public.get_archive_replays()
RETURNS TABLE(puzzle_number integer, rounds_solved integer, total_misses integer,
              round_events jsonb, peek_round integer, played_at timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT a.puzzle_number, a.rounds_solved, a.total_misses, a.round_events, a.peek_round, a.played_at
  FROM public.archive_replays a
  WHERE auth.uid() IS NOT NULL AND a.user_id = auth.uid()
  ORDER BY a.puzzle_number;
$function$;
REVOKE ALL ON FUNCTION public.get_archive_replays() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_archive_replays() TO authenticated, service_role;
