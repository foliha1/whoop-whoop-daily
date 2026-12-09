import { tr, trn } from "@/lib/i18n";
export const nextMidnight = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

export function hoursToNextPuzzle(now: Date = new Date()): number {
  return Math.max(1, Math.ceil((nextMidnight(now) - now.getTime()) / 3_600_000));
}

export function formatNextPuzzle(now: Date = new Date()): string {
  return tr("Next puzzle in {n}h", { n: hoursToNextPuzzle(now) });
}

export function formatNextDaily(now: Date = new Date()): { visible: string; spoken: string } {
  const minutes = Math.max(1, Math.ceil((nextMidnight(now) - now.getTime()) / 60_000));
  if (minutes < 60) {
    return {
      visible: tr("Next Daily in {n}min", { n: minutes }),
      spoken: trn(minutes, "Next Daily in {n} minute", "Next Daily in {n} minutes"),
    };
  }
  const hours = Math.ceil(minutes / 60);
  return {
    visible: trn(hours, "Next Daily in {n}hr", "Next Daily in {n}hrs"),
    spoken: trn(hours, "Next Daily in {n} hour", "Next Daily in {n} hours"),
  };
}

/** Daily tile icon clock: sun 06:00–17:59 local, moon otherwise. Independent of theme. */
export function isDaytime(now: Date = new Date()): boolean {
  const h = now.getHours();
  return h >= 6 && h < 18;
}
