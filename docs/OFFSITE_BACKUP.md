# Off-site backup

`nightly-backup` keeps copies **inside** this backend. If the backend itself
disappeared, those copies would go with it. The off-site backup keeps a second
copy somewhere Felix owns: a private GitHub repo, `foliha1/whoop-whoop-backups`.

## How it works

1. `supabase/functions/offsite-export` reads every table in the public schema
   (found automatically, so new tables are included) and every sign-in account.
   It only reads. It needs the header `x-offsite-secret`.
2. A GitHub Action in the private backups repo calls it at 03:40 UTC every
   night, packs everything into `whoop-whoop-YYYY-MM-DD.tar.gz`, and keeps it
   for 35 days. On the 1st of each month it also commits that file into the
   repo, so one copy per month is kept for good.
3. If a call fails or a core table comes back empty, the run fails and GitHub
   emails Felix.

## Setup (once)

- Lovable Cloud secret `OFFSITE_BACKUP_SECRET`: a random password, 32+ characters.
- Backups repo secrets:
  - `OFFSITE_EXPORT_URL` = `https://ykbsctucsvmdaliersjm.supabase.co/functions/v1/offsite-export`
  - `OFFSITE_BACKUP_SECRET` = the same password.

## What a backup holds

- One `.jsonl` file per table (one row per line, exactly as stored).
- `_auth_users.jsonl`: sign-in accounts (id, email, dates). Sign-in is by
  emailed code, so there are no passwords.
- `manifest.json`: row count per table.

The table structure, functions and security rules are not in the backup. They
live in this repo (`drizzle/migrations`, `supabase/migrations`), so a new
backend is rebuilt from the repo and then filled from the backup.

## Moving off Lovable later

For the actual move, also take Lovable's own full export once (More → Database
→ Manage → Settings → Export data). It is a complete PostgreSQL archive that
`pg_restore` loads straight into a new Supabase project.
