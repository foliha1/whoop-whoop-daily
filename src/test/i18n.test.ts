import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ES } from "@/i18n/es";
import { __setLangForTests, tr, trn } from "@/lib/i18n";

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "test" ? [] : sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) && name !== "i18n.ts" && name !== "i18nRich.tsx" ? [p] : [];
  });
}

/** Every literal key passed to tr("…") / trn(n, "…", "…") in the app. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/\btr(?:Rich)?\(\s*("(?:[^"\\]|\\.)*")/g)) keys.add(JSON.parse(m[1]));
    for (const m of text.matchAll(/\btrn\([^,]+,\s*("(?:[^"\\]|\\.)*"),\s*("(?:[^"\\]|\\.)*")/g)) {
      keys.add(JSON.parse(m[1]));
      keys.add(JSON.parse(m[2]));
    }
  }
  return [...keys];
}

describe("i18n", () => {
  afterEach(() => __setLangForTests("en"));

  it("has a Spanish entry for every tr() string in the app", () => {
    const missing = literalKeys().filter((k) => !(k in ES));
    expect(missing).toEqual([]);
  });

  it("keeps the same {placeholders} in every Spanish entry", () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
    const bad = Object.entries(ES).filter(([en, es]) => names(en) !== names(es) && !en.includes("{Blue}") && !en.includes("{red}"));
    expect(bad).toEqual([]);
  });

  it("returns English in English and Spanish in Spanish, filling placeholders", () => {
    expect(tr("Round {n} of {total}", { n: 2, total: 3 })).toBe("Round 2 of 3");
    __setLangForTests("es");
    expect(tr("Round {n} of {total}", { n: 2, total: 3 })).toBe("Ronda 2 de 3");
    expect(trn(1, "{n} miss", "{n} misses")).toBe("1 fallo");
    expect(trn(2, "{n} miss", "{n} misses")).toBe("2 fallos");
    expect(tr("Not a key yet")).toBe("Not a key yet");
  });
});
