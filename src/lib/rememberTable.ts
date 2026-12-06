import { ACTIVE_TABLE_KEY, isClassicPath, tableUrl, TABLE_RETURN_PATH_KEY } from "@/lib/classicReliability";

// Keep the table in the URL (and remember it for this tab) so a reload
// returns to the same table. replaceState: the back button isn't polluted.
// Leaving (or never joining) keeps the player where they were: Home stays
// Home, so a reload after "Back" doesn't jump to /classic.html.
export function rememberTable(code: string | null) {
  try {
    const here = window.location.pathname;
    let leavePath = here;
    if (code) {
      if (!isClassicPath(here)) sessionStorage.setItem(TABLE_RETURN_PATH_KEY, here);
    } else {
      if (isClassicPath(here)) leavePath = sessionStorage.getItem(TABLE_RETURN_PATH_KEY) ?? "/classic.html";
      sessionStorage.removeItem(TABLE_RETURN_PATH_KEY);
    }
    window.history.replaceState(window.history.state, "", tableUrl(window.location.search, code, leavePath));
    if (code) sessionStorage.setItem(ACTIVE_TABLE_KEY, code.toUpperCase());
    else sessionStorage.removeItem(ACTIVE_TABLE_KEY);
  } catch { /* non-fatal */ }
}
