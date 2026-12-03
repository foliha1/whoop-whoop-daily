// ============================================================================
// ac-subscribe — the only endpoint the client calls for the daily email signup.
//
// Order of operations is deliberate:
//   1. validate the address
//   2. write it to our own database (this decides success/failure)
//   3. best-effort push to ActiveCampaign; a failure there is logged and
//      swallowed so we never lose an address because a third party was down.
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { trackSignup } from "./activity.ts";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// --- Rate limit -------------------------------------------------------------
// Database-backed so it holds across instances: a shared per-day counter keyed
// on the caller's IP. A real person signs up once; the cap only stops stuffing.
const MAX_PER_IP_PER_DAY = 20;

// The LAST x-forwarded-for entry: the first is whatever the caller sends (a
// test on 3 Dec 2026 showed a made-up first entry becoming the key), while
// the hosting edge appends the real address at the end.
function clientIp(req: Request): string {
  const parts = (req.headers.get("x-forwarded-for") ?? "")
    .split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length > 0) return parts[parts.length - 1];
  return req.headers.get("cf-connecting-ip") ?? "unknown";
}

/** True when the caller has exceeded today's cap. Failures never block signup. */
async function rateLimited(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  ip: string,
): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("rl_hit", {
      p_bucket: "ac_subscribe_ip",
      p_key: ip,
      p_max: MAX_PER_IP_PER_DAY,
    });
    if (error) {
      console.error("ac-subscribe: rl_hit failed", error.message);
      return false;
    }
    return data === false;
  } catch (err) {
    console.error("ac-subscribe: rl_hit threw", err);
    return false;
  }
}


// --- ActiveCampaign ---------------------------------------------------------

/**
 * Creates (or finds) the contact and adds it to the configured list.
 * Returns ok=true only when the contact is on the list, plus the contact id so
 * the caller can seed custom fields.
 */
// "WW: Updates" — general updates list every signed-in player joins.
const UPDATES_LIST_ID = "6";

async function syncToActiveCampaign(
  email: string,
  listOverride?: string,
): Promise<{ ok: boolean; contactId: string | null }> {
  const base = (Deno.env.get("AC_API_URL") ?? "").replace(/\/+$/, "");
  const key = Deno.env.get("AC_API_KEY") ?? "";
  const listId = listOverride ?? Deno.env.get("AC_LIST_ID") ?? "";
  if (!base || !key || !listId) {
    console.error("ac-subscribe: ActiveCampaign env vars missing");
    return { ok: false, contactId: null };
  }

  const headers = { "Api-Token": key, "Content-Type": "application/json" };

  let contactId: string | null = null;

  const created = await fetch(`${base}/api/3/contacts`, {
    method: "POST",
    headers,
    body: JSON.stringify({ contact: { email } }),
  });
  const createdBody = await created.text();

  if (created.ok) {
    try {
      contactId = JSON.parse(createdBody)?.contact?.id ?? null;
    } catch {
      contactId = null;
    }
  } else {
    // Duplicate email is the expected non-ok case — look the contact up instead.
    console.error("ac-subscribe: contact create failed", created.status, createdBody);
    const found = await fetch(
      `${base}/api/3/contacts?email=${encodeURIComponent(email)}`,
      { headers },
    );
    const foundBody = await found.text();
    if (!found.ok) {
      console.error("ac-subscribe: contact lookup failed", found.status, foundBody);
      return { ok: false, contactId: null };
    }
    try {
      contactId = JSON.parse(foundBody)?.contacts?.[0]?.id ?? null;
    } catch {
      contactId = null;
    }
  }

  if (!contactId) {
    console.error("ac-subscribe: no contact id resolved");
    return { ok: false, contactId: null };
  }

  const listed = await fetch(`${base}/api/3/contactLists`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      contactList: { list: Number(listId), contact: Number(contactId), status: 1 },
    }),
  });
  const listedBody = await listed.text();
  if (!listed.ok) {
    console.error("ac-subscribe: list add failed", listed.status, listedBody);
    return { ok: false, contactId };
  }
  return { ok: true, contactId };
}

/**
 * Resolves the id of the custom field whose personalization tag is `perstag`.
 * Pages through /api/3/fields until it finds it. Null on anything unexpected.
 */
async function findFieldIdByPerstag(
  base: string,
  headers: Record<string, string>,
  perstag: string,
): Promise<string | null> {
  const limit = 100;
  for (let offset = 0; offset < 1000; offset += limit) {
    const res = await fetch(
      `${base}/api/3/fields?limit=${limit}&offset=${offset}`,
      { headers },
    );
    const body = await res.text();
    if (!res.ok) {
      console.error("ac-subscribe: fields lookup failed", res.status, body);
      return null;
    }
    let fields: Array<{ id?: string; perstag?: string }> = [];
    try {
      fields = JSON.parse(body)?.fields ?? [];
    } catch {
      console.error("ac-subscribe: fields body unparseable", body.slice(0, 200));
      return null;
    }
    const hit = fields.find((f) => (f.perstag ?? "").toUpperCase() === perstag);
    if (hit?.id) return String(hit.id);
    if (fields.length < limit) break;
  }
  console.error("ac-subscribe: no field found with perstag", perstag);
  return null;
}

/**
 * Seeds WWD_NUMBER on the contact. Best effort: every failure is logged and
 * reported as false, and never affects the signup outcome. An existing value is
 * overwritten.
 */
async function writePuzzleNumber(
  contactId: string,
  puzzleNumber: number,
): Promise<boolean> {
  const base = (Deno.env.get("AC_API_URL") ?? "").replace(/\/+$/, "");
  const key = Deno.env.get("AC_API_KEY") ?? "";
  if (!base || !key) return false;
  const headers = { "Api-Token": key, "Content-Type": "application/json" };

  const fieldId = await findFieldIdByPerstag(base, headers, "WWD_NUMBER");
  if (!fieldId) return false;

  const res = await fetch(`${base}/api/3/fieldValues`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      fieldValue: {
        contact: Number(contactId),
        field: Number(fieldId),
        value: String(puzzleNumber),
      },
    }),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error("ac-subscribe: field value write failed", res.status, body);
    return false;
  }
  return true;
}


// --- Handler ----------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);




  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  const email = String(body.email ?? "").trim().toLowerCase();
  const visitorId =
    typeof body.visitorId === "string" && body.visitorId.trim().length > 0
      ? body.visitorId.trim().slice(0, 128)
      : null;
  const source =
    body.source === "landing" || body.source === "prelaunch" || body.source === "home"
      ? body.source
      : "daily_result";
  // Seeded once at signup by an AC automation from here on, so an invalid or
  // absent value means we skip the field write entirely rather than guess.
  const rawNumber = body.puzzleNumber;
  const puzzleNumber =
    typeof rawNumber === "number" &&
    Number.isInteger(rawNumber) &&
    rawNumber >= 1 &&
    rawNumber <= 100000
      ? rawNumber
      : null;

  if (email.length === 0 || email.length > 255 || !EMAIL_RE.test(email)) {
    return json({ error: "Invalid email address" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  if (await rateLimited(supabase, clientIp(req))) {
    return json({ error: "Too many requests" }, 429);
  }



  // Updates list: account sign-in requires the signed-in owner of the address.
  // The public pre-order popup may subscribe directly, rate-limited above; it
  // never writes a Daily reminder row or seeds the Daily puzzle-number field.
  if (body.list === "updates") {
    const preorderSignup = body.source === "preorder";
    if (!preorderSignup) {
      const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
      const { data: who } = await supabase.auth.getUser(token);
      if ((who?.user?.email ?? "").toLowerCase() !== email) {
        return json({ error: "Sign in first" }, 401);
      }
    }
    const test = email.endsWith("@whoop-test.invalid") || /^[^@]+\+deltest@/.test(email);
    const { ok } = test ? { ok: true } : await syncToActiveCampaign(email, UPDATES_LIST_ID);
    if (preorderSignup && !ok) {
      return json({ ok: false, error: "Could not save subscription" }, 502);
    }
    return json({ ok: true, syncedToAc: test ? false : ok, ...(test ? { test: true } : {}) });
  }

  // 1. Our database is the source of truth and decides the outcome.
  const { data: saved, error: saveError } = await supabase.rpc("subscribe_daily", {
    p_email: email,
    p_visitor_id: visitorId,
    p_source: source,
  });

  if (saveError || saved !== true) {
    console.error("ac-subscribe: subscribe_daily failed", saveError?.message ?? saved);
    return json({ ok: false, error: "Could not save subscription" }, 500);
  }

  // Record each saved signup attempt; test addresses never reach ActiveCampaign.
  const test = email.endsWith("@whoop-test.invalid") || /^[^@]+\+deltest@/.test(email);
  const { syncedToAc, numberSynced } = await trackSignup({
    email, source, puzzleNumber, skip: test,
    record: async (row) => {
      const { data, error } = await supabase.from("subscriber_activity").insert(row).select("id").single();
      if (error) throw error;
      return data?.id ?? null;
    },
    finish: async (id, row) => {
      const { error } = await supabase.from("subscriber_activity").update(row).eq("id", id);
      if (error) throw error;
    },
    sync: () => syncToActiveCampaign(email),
    seed: writePuzzleNumber,
  });

  if (syncedToAc) {
    const { error: markError } = await supabase
      .from("daily_subscribers")
      .update({ synced_to_ac: true })
      .eq("email", email);
    if (markError) {
      console.error("ac-subscribe: could not mark synced_to_ac", markError.message);
    }
  }

  return json({ ok: true, syncedToAc, numberSynced, ...(test ? { test: true } : {}) });
});
