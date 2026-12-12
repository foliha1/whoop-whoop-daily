import { todayIso } from "@/lib/adminExport";

/** Inclusive local-calendar windows, matching the dashboard's date inputs. */
export function adminDateRange(days: number, now = new Date()) {
  const from = new Date(now);
  from.setDate(from.getDate() - (days - 1));
  return { from: todayIso(from), to: todayIso(now) };
}

export type AdminQuickRange = "yesterday" | "7" | "14" | "month";

/** The quick range buttons, in order. */
export const ADMIN_QUICK_RANGES: { key: AdminQuickRange; label: string }[] = [
  { key: "yesterday", label: "Yesterday" },
  { key: "7", label: "Past 7 days" },
  { key: "14", label: "Past 14 days" },
  { key: "month", label: "Past month" },
];

/**
 * Whole finished days only: every quick range ends yesterday, so a half-done
 * today never drags an average down. "Past month" runs from the same date
 * last month (clamped to month end) through yesterday.
 */
export function adminQuickRange(key: AdminQuickRange, now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  let start: Date;
  if (key === "yesterday") start = end;
  else if (key === "month") {
    const day = now.getDate();
    const lastOfPrev = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    start = new Date(now.getFullYear(), now.getMonth() - 1, Math.min(day, lastOfPrev));
  } else start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (Number(key) - 1));
  return { from: todayIso(start), to: todayIso(end) };
}

/** Chart geometry only: raw counts and conversion rates remain untouched. */
export function adminBarPercent(count: number, baseline: number): number {
  if (!Number.isFinite(count) || !Number.isFinite(baseline) || baseline <= 0) return 0;
  return Math.min(100, Math.max(0, count / baseline * 100));
}