export const nextMidnight = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

export function hoursToNextPuzzle(now: Date = new Date()): number {
  return Math.max(1, Math.ceil((nextMidnight(now) - now.getTime()) / 3_600_000));
}

export function formatNextPuzzle(now: Date = new Date()): string {
  return `Next puzzle in ${hoursToNextPuzzle(now)}h`;
}

export function formatNextDaily(now: Date = new Date()): { visible: string; spoken: string } {
  const minutes = Math.max(1, Math.ceil((nextMidnight(now) - now.getTime()) / 60_000));
  if (minutes < 60) {
    return {
      visible: `Next Daily in ${minutes}min`,
      spoken: `Next Daily in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
    };
  }
  const hours = Math.ceil(minutes / 60);
  return {
    visible: `Next Daily in ${hours}${hours === 1 ? "hr" : "hrs"}`,
    spoken: `Next Daily in ${hours} ${hours === 1 ? "hour" : "hours"}`,
  };
}

/** Daily tile icon clock: sun 06:00–17:59 local, moon otherwise. Independent of theme. */
export function isDaytime(now: Date = new Date()): boolean {
  const h = now.getHours();
  return h >= 6 && h < 18;
}
