import { describe, it, expect } from "vitest";
import { debugAllowedHost, debugQueryOn } from "@/lib/previewHost";

// ?debug=1 can show tomorrow's Daily board, so it must stay off on the public game.
describe("debug host lock", () => {
  it("is off on the public game hosts", () => {
    for (const h of ["whoop-whoop.com", "www.whoop-whoop.com", "whoop-whoop.lovable.app"]) {
      expect(debugAllowedHost(h)).toBe(false);
      expect(debugQueryOn("?debug=1&day=1", h)).toBe(false);
    }
  });

  it("works on Lovable previews and local development", () => {
    for (const h of ["id-preview--abc.lovable.app", "abc.lovableproject.com", "localhost", "127.0.0.1"]) {
      expect(debugAllowedHost(h)).toBe(true);
      expect(debugQueryOn("?debug=1", h)).toBe(true);
    }
  });

  it("needs debug=1 even where allowed", () => {
    expect(debugQueryOn("?day=1", "localhost")).toBe(false);
    expect(debugQueryOn("?debug=0", "localhost")).toBe(false);
  });
});
