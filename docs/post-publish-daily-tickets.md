# Post-publish: Daily run tickets (security pass 3)

Merging this PR changes the database right away: rate limits now use the real
internet address, and the server starts handing out Daily run tickets. Results
without a ticket are still accepted, so the published app keeps working.

Do these after the app is published.

1. **Wait one full day** so players are on the new app (it asks for a ticket
   at Start).
2. **Check that tickets arrive.** Run:

   ```sql
   SELECT count(*) FILTER (WHERE run_id IS NOT NULL) AS with_ticket,
          count(*) AS total
   FROM public.daily_results
   WHERE created_at > now() - interval '1 day';
   ```

   Nearly every row should have a ticket. Also look for refusals:

   ```sql
   SELECT props->>'reason' AS reason, count(*)
   FROM public.daily_events
   WHERE event = 'result_rejected' AND created_at > now() - interval '1 day'
   GROUP BY 1 ORDER BY 2 DESC;
   ```

   `ticket_*` reasons should be rare. Many `ticket_clock_mismatch` or
   `ticket_too_fast` from real players means the limits in
   `daily_ticket_reject_reason` are too tight: loosen them before step 3.
3. **Require tickets.** Add a migration with:

   ```sql
   CREATE OR REPLACE FUNCTION public.daily_ticket_required()
    RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT true $f$;
   ```

   From then on a result with no ticket is refused with reason `no_ticket`.
4. **Check the address fix.** Run:

   ```sql
   SELECT bucket, key, count FROM public.write_limits
   WHERE day = current_date AND bucket LIKE '%ip' ORDER BY count DESC LIMIT 10;
   ```

   Keys should look like ordinary public addresses spread across many values.
   If one key holds almost every hit (a hosting address, not players), the
   edge appends more than one entry: switch `request_ip()` to the right entry.
   Do the same check for the `ac_subscribe_ip` bucket after a few signups.
