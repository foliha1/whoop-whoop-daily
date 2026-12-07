# Leaderboards

`/leaderboard` has two boards. Both are built in SQL
(`drizzle/migrations/0058_leaderboards.sql`) and only presented by
`src/pages/LeaderboardPage.tsx`. Switch: `LEADERBOARDS_ENABLED` in
`src/lib/featureFlags.ts`.

- **Today**: the first result per player for today's Daily. Ranked by rounds
  solved, fewest misses, no Peek, harder level (Intense > Focused > Relaxed),
  then server time. Top 20 plus your own row.
- **This week**: Whoop Points (with the Intense bonus) earned Monday to Sunday.

## Trust rules

- Only results with a Daily run ticket rank. Tickets stay optional; unticketed
  results still count for streaks and points.
- Time = `daily_results.created_at - daily_runs.started_at` (server clocks).
- A run faster than its study window + 8 s never ranks.
- Answers carry no browser or user ids, only `row_key` (10 hex characters of
  `md5('ww-board:' || identity)`).

## Names

Signed-in players: their profile name. Everyone else: the name they use at
Together tables, copied to `board_names` when they open the board or save a
name (`set_board_name`). No name: "Player" plus 4 characters of the row key.

## Hiding a row

Signed in as an admin, in the browser console on the live site, or via SQL:

```sql
INSERT INTO public.board_hidden (row_key, hidden_by) VALUES ('<row_key>', 'felix');
```

`admin_set_board_hidden(row_key, true|false)` does the same for a signed-in
admin. Find a row_key in the network answer of `get_daily_board`.

## After merge

Merging to GitHub does not run the migration. Ask Lovable's agent to apply
pending migrations (0058), then publish. Check with:

```sql
SELECT count(*) FROM public.get_daily_board(<today's puzzle number>, 'x');
```
