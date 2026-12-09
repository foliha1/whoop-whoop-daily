/** Glue the last few words together so a paragraph never ends on a lone word (a widow). */
export function tieLastWords(copy: string, count = 3): string {
  const words = copy.split(" ");
  if (words.length < count + 1) return copy;
  return [...words.slice(0, -count), words.slice(-count).join(" ")].join(" ");
}
