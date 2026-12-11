-- Admin overview: count new accounts properly (11 Dec 2026).
--
-- "New signups" used to add up Daily reminder list joins plus new rows in
-- player_profiles. A profile row is only made when a player picks a display
-- name, and most players who sign in never do, so new accounts were missing
-- from the dashboard (Dec 11: 2 sign-ins, 0 shown). The lifetime "accounts"
-- number had the same problem.
--
-- Now:
--   * accounts = sign-in accounts that finished the email code
--     (auth.users.email_confirmed_at), admins left out when hiding admins.
--   * trend gets 'accounts' (finished sign-ins that day), 'reminders' (Daily
--     reminder list joins that day) and 'players' (people who played any
--     format that day). 'signups' stays as accounts + reminders so older
--     screens and exports keep working.
--   * 'pending_today' = codes asked for today that were never typed in.
--   * each source row gets 'accounts' (browsers linked to an account).
--   * sources: the referrer is now read with or without "https://". The app
--     has always saved bare hosts ("google.com"), which the old split on '//'
--     read as empty, so every visitor without a utm tag was filed under
--     Direct (Dec 11: 447 Search, 254 dailydle.org, ~140 Instagram hidden).
-- Everything else is unchanged.

CREATE OR REPLACE FUNCTION public.admin_overview(p_hide_admin boolean DEFAULT true, p_visitor_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  out jsonb;
  today date := (now() AT TIME ZONE 'utc')::date;
BEGIN
  IF NOT public.is_admin() THEN RETURN NULL; END IF;

  WITH hidden AS (
    SELECT visitor_id FROM public.admin_hidden_visitors() WHERE p_hide_admin
  ),
  d AS (SELECT DISTINCT visitor_id v FROM public.daily_results WHERE visitor_id IS NOT NULL AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
  s AS (SELECT DISTINCT visitor_id v FROM public.solo_games WHERE visitor_id IS NOT NULL AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
  t AS (SELECT DISTINCT visitor_id v FROM public.room_members WHERE visitor_id IS NOT NULL AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
  anyf AS (SELECT v FROM d UNION SELECT v FROM s UNION SELECT v FROM t),
  fmt AS (
    SELECT a.v, (a.v IN (SELECT v FROM d))::int + (a.v IN (SELECT v FROM s))::int + (a.v IN (SELECT v FROM t))::int AS n
    FROM anyf a
  ),
  days AS (
    SELECT visitor_id v, count(DISTINCT puzzle_date) n FROM public.daily_results
    WHERE visitor_id NOT IN (SELECT visitor_id FROM hidden) GROUP BY 1
  ),
  yday AS (SELECT DISTINCT visitor_id v FROM public.daily_results WHERE puzzle_date = today - 2 AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
  tday AS (SELECT DISTINCT visitor_id v FROM public.daily_results WHERE puzzle_date = today - 1 AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
  subs AS (SELECT * FROM public.daily_subscribers WHERE visitor_id IS NULL OR visitor_id NOT IN (SELECT visitor_id FROM hidden)),
  accts AS (
    SELECT u.id, u.created_at, u.email_confirmed_at FROM auth.users u
    WHERE NOT (p_hide_admin AND lower(trim(u.email)) IN (SELECT email FROM public.admin_allowlist))
  ),
  linked AS (SELECT DISTINCT visitor_id v FROM public.player_devices WHERE visitor_id IS NOT NULL),
  signed AS (
    SELECT visitor_id v FROM public.daily_subscribers WHERE visitor_id IS NOT NULL
    UNION SELECT v FROM linked
  ),
  first_touch AS (
    SELECT DISTINCT ON (visitor_id) visitor_id v,
      lower(coalesce(nullif(utm_source, ''), nullif(split_part(regexp_replace(referrer, '^[a-z][a-z0-9+.-]*://', '', 'i'), '/', 1), ''), 'direct')) src
    FROM public.daily_events
    WHERE visitor_id NOT IN (SELECT visitor_id FROM hidden)
    ORDER BY visitor_id, created_at
  ),
  named AS (
    SELECT v, CASE
      WHEN src LIKE '%playlin%' THEN 'playlin.io'
      WHEN src LIKE '%sussydle%' THEN 'sussydle.com'
      WHEN src LIKE '%dailydle%' THEN 'dailydle.org'
      WHEN src LIKE '%instagram%' OR src IN ('ig', 'reels') THEN 'Instagram'
      WHEN src LIKE '%threads%' THEN 'Threads'
      WHEN src LIKE '%facebook%' OR src = 'fb' THEN 'Facebook'
      WHEN src LIKE '%google%' OR src LIKE '%bing%' THEN 'Search'
      WHEN src LIKE '%lovable%' THEN 'Lovable preview'
      WHEN src = 'direct' OR src LIKE '%whoop-whoop%' THEN 'Direct'
      ELSE 'Other' END AS source
    FROM first_touch
  ),
  ev AS (SELECT * FROM public.daily_events WHERE visitor_id NOT IN (SELECT visitor_id FROM hidden)),
  ae AS (SELECT * FROM public.analytics_events WHERE visitor_id IS NULL OR visitor_id NOT IN (SELECT visitor_id FROM hidden))
  SELECT jsonb_build_object(
    'since', (SELECT min(puzzle_date) FROM public.daily_results),
    'today', today,
    'hidden_browsers', (SELECT count(*) FROM hidden),
    'this_browser_hidden', p_visitor_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.admin_excluded_browsers WHERE visitor_id = p_visitor_id),
    'players', jsonb_build_object(
      'any', (SELECT count(*) FROM anyf),
      'daily', (SELECT count(*) FROM d),
      'solo', (SELECT count(*) FROM s),
      'together', (SELECT count(*) FROM t),
      'all_three', (SELECT count(*) FROM fmt WHERE n = 3),
      'two_plus', (SELECT count(*) FROM fmt WHERE n >= 2)
    ),
    'returning', jsonb_build_object(
      'lifetime_players', (SELECT count(*) FROM days),
      'lifetime_back', (SELECT count(*) FROM days WHERE n >= 2),
      'return_day', today - 1,
      'yesterday_players', (SELECT count(*) FROM yday),
      'yesterday_back', (SELECT count(*) FROM yday JOIN tday USING (v))
    ),
    'list', jsonb_build_object(
      'total', (SELECT count(*) FROM subs),
      'by_source', coalesce((SELECT jsonb_agg(jsonb_build_object('source', src, 'n', n) ORDER BY n DESC)
        FROM (SELECT coalesce(source, 'unknown') src, count(*) n FROM subs GROUP BY 1) x), '[]'::jsonb),
      'accounts', (SELECT count(*) FROM accts WHERE email_confirmed_at IS NOT NULL),
      'reminder_yes', (SELECT count(*) FROM public.reminder_consents WHERE consented)
    ),
    'pending_today', (SELECT count(*) FROM accts WHERE email_confirmed_at IS NULL AND (created_at AT TIME ZONE 'utc')::date = today),
    'shares', jsonb_build_object(
      'lifetime', (SELECT count(*) FROM ev WHERE event = 'share_clicked'),
      'today', (SELECT count(*) FROM ev WHERE event = 'share_clicked' AND (created_at AT TIME ZONE 'utc')::date = today),
      'invites_lifetime', (SELECT count(*) FROM ae WHERE event_type = 'invite_link_clicked'),
      'invites_today', (SELECT count(*) FROM ae WHERE event_type = 'invite_link_clicked' AND (created_at AT TIME ZONE 'utc')::date = today)
    ),
    'preorder', jsonb_build_object(
      'clicks', (SELECT count(*) FROM ae WHERE event_type = 'preorder_click'),
      'clicks_today', (SELECT count(*) FROM ae WHERE event_type = 'preorder_click' AND (created_at AT TIME ZONE 'utc')::date = today),
      'views', (SELECT count(*) FROM ae WHERE event_type = 'preorder_view')
    ),
    'sources', coalesce((SELECT jsonb_agg(row_to_json(x) ORDER BY x.visitors DESC) FROM (
      SELECT n.source,
        count(*) AS visitors,
        count(*) FILTER (WHERE n.v IN (SELECT v FROM days)) AS played,
        count(*) FILTER (WHERE n.v IN (SELECT v FROM days WHERE n >= 2)) AS returned,
        count(*) FILTER (WHERE n.v IN (SELECT v FROM signed)) AS signed_up,
        count(*) FILTER (WHERE n.v IN (SELECT v FROM linked)) AS accounts
      FROM named n GROUP BY n.source
    ) x), '[]'::jsonb),
    'trend', (SELECT jsonb_agg(jsonb_build_object(
        'day', g.day,
        'players', (SELECT count(*) FROM (
            SELECT visitor_id FROM public.daily_results WHERE puzzle_date = g.day
            UNION SELECT visitor_id FROM public.solo_games WHERE (started_at AT TIME ZONE 'utc')::date = g.day
            UNION SELECT visitor_id FROM public.room_members WHERE (created_at AT TIME ZONE 'utc')::date = g.day
          ) p WHERE visitor_id IS NOT NULL AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
        'daily', (SELECT count(DISTINCT visitor_id) FROM public.daily_results WHERE puzzle_date = g.day AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
        'solo', (SELECT count(DISTINCT visitor_id) FROM public.solo_games WHERE (started_at AT TIME ZONE 'utc')::date = g.day AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
        'together', (SELECT count(DISTINCT visitor_id) FROM public.room_members WHERE (created_at AT TIME ZONE 'utc')::date = g.day AND visitor_id NOT IN (SELECT visitor_id FROM hidden)),
        'accounts', (SELECT count(*) FROM accts WHERE (email_confirmed_at AT TIME ZONE 'utc')::date = g.day),
        'reminders', (SELECT count(*) FROM subs WHERE (created_at AT TIME ZONE 'utc')::date = g.day),
        'signups', (SELECT count(*) FROM accts WHERE (email_confirmed_at AT TIME ZONE 'utc')::date = g.day)
                 + (SELECT count(*) FROM subs WHERE (created_at AT TIME ZONE 'utc')::date = g.day)
      ) ORDER BY g.day)
      FROM (SELECT generate_series(today - 29, today, interval '1 day')::date AS day) g)
  ) INTO out;

  RETURN out;
END $function$;
