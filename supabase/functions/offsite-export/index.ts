// ============================================================================
// offsite-export — hands a full copy of the data to a backup job that runs
// OUTSIDE this backend (a GitHub Action in Felix's private backups repo).
//
// Why: nightly-backup writes to a bucket inside this same backend, so if the
// backend itself went away the backups would go with it. This function lets an
// outside job pull every table, plus the sign-in accounts, once a night.
//
// It only reads. It never writes, deletes or changes anything.
//
// Auth: POST with header x-offsite-secret = OFFSITE_BACKUP_SECRET. No secret
// set means the function refuses everything.
//
// Calls (JSON body):
//   { "action": "tables" }                -> { tables: ["daily_results", ...] }
//   { "action": "table", "name": "..." }  -> JSON Lines, one row per line
//   { "action": "users" }                 -> JSON Lines, one sign-in account per line
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const PAGE = 1000;

// deno-lint-ignore no-explicit-any
type Client = ReturnType<typeof createClient<any>>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const jsonl = (body: string, rows: number) =>
  new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/x-ndjson", "x-row-count": String(rows) },
  });

/** Compares two strings in constant time so the secret can't be guessed by timing. */
function sameSecret(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const n = Math.max(ea.length, eb.length);
  for (let i = 0; i < n; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

/**
 * Every table and view the data API can see in the public schema, read from
 * its own description of itself. New tables are picked up with no code change.
 */
async function listTables(url: string, key: string): Promise<string[]> {
  const res = await fetch(`${url}/rest/v1/`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/openapi+json" },
  });
  if (!res.ok) throw new Error(`table list: HTTP ${res.status}`);
  const spec = await res.json();
  const names = Object.keys(spec.definitions ?? {});
  return names.filter((n) => /^[a-z0-9_]+$/.test(n)).sort();
}

/** Reads one table in pages. Ordered by id when the table has one, so pages never overlap. */
async function dumpTable(supabase: Client, table: string): Promise<{ body: string; rows: number }> {
  const parts: string[] = [];
  let rows = 0;
  let from = 0;
  let ordered = true;

  for (;;) {
    let q = supabase.from(table).select("*");
    if (ordered) q = q.order("id", { ascending: true });
    const { data, error } = await q.range(from, from + PAGE - 1);

    if (error) {
      // No id column: fall back to the table's natural order, from the start.
      if (ordered && from === 0) {
        ordered = false;
        continue;
      }
      throw new Error(`${table}: ${error.message}`);
    }
    const page = data ?? [];
    for (const row of page) parts.push(JSON.stringify(row));
    rows += page.length;
    if (page.length < PAGE) break;
    from += PAGE;
  }

  return { body: parts.length > 0 ? parts.join("\n") + "\n" : "", rows };
}

/** Every sign-in account (email, id, dates, metadata). Sign-in is by emailed code, so there are no passwords to copy. */
async function dumpUsers(supabase: Client): Promise<{ body: string; rows: number }> {
  const parts: string[] = [];
  let page = 1;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`users: ${error.message}`);
    const users = data?.users ?? [];
    for (const u of users) parts.push(JSON.stringify(u));
    if (users.length < PAGE) break;
    page += 1;
  }
  return { body: parts.length > 0 ? parts.join("\n") + "\n" : "", rows: parts.length };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expected = Deno.env.get("OFFSITE_BACKUP_SECRET") ?? "";
  const provided = req.headers.get("x-offsite-secret") ?? "";
  if (expected.length < 32 || !sameSecret(provided, expected)) {
    return json({ error: "Unauthorized" }, 401);
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  let body: { action?: string; name?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request" }, 400);
  }

  try {
    if (body.action === "tables") {
      return json({ tables: await listTables(url, key) });
    }
    if (body.action === "table") {
      const name = String(body.name ?? "");
      const known = await listTables(url, key);
      if (!known.includes(name)) return json({ error: "Unknown table" }, 400);
      const { body: out, rows } = await dumpTable(supabase, name);
      console.log(`offsite-export: ${name} rows=${rows}`);
      return jsonl(out, rows);
    }
    if (body.action === "users") {
      const { body: out, rows } = await dumpUsers(supabase);
      console.log(`offsite-export: users rows=${rows}`);
      return jsonl(out, rows);
    }
    return json({ error: "Unknown action" }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`offsite-export: FAILED ${message}`);
    return json({ error: message }, 500);
  }
});
