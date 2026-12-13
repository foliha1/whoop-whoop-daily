import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { boardName, levelMood, weekLabel } from "@/lib/leaderboards";

const rpc = vi.fn();
vi.mock("@/lib/db", () => ({
  getSupabase: async () => ({ rpc: (...args: unknown[]) => rpc(...args) }),
}));
vi.mock("@/lib/account", () => ({ getSessionUserId: () => null }));

const dailyRow = (i: number, extra: Record<string, unknown> = {}) => ({
  rank_position: i + 1,
  row_key: `abc${String(i).padStart(7, "0")}`,
  display_name: i === 1 ? null : `P${i}`,
  rounds_solved: 3,
  total_misses: i,
  peek_used: false,
  study_level: i === 0 ? "blink" : "look",
  server_ms: 20000 + i,
  is_me: false,
  total_ranked: 60,
  ...extra,
});

describe("leaderboard helpers", () => {
  it("names a nameless row by its key", () => {
    expect(boardName({ display_name: null, row_key: "a1b2c3d4e5" })).toBe("Player A1B2");
    expect(boardName({ display_name: "Kya", row_key: "a1b2c3d4e5" })).toBe("Kya");
  });
  it("maps Daily levels to their moods", () => {
    expect(levelMood("study")).toBe("relaxed");
    expect(levelMood("look")).toBe("focused");
    expect(levelMood("blink")).toBe("intense");
    expect(levelMood("glance")).toBe("intense");
  });
  it("labels a week Monday to Sunday", () => {
    expect(weekLabel("2026-12-07")).toBe("Dec 7 – Dec 13");
  });
});

describe("Leaderboard page", () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it("shows the top 20 and pins my row underneath", async () => {
    const top = Array.from({ length: 20 }, (_, i) => dailyRow(i));
    const me = dailyRow(57, { rank_position: 58, is_me: true, display_name: null });
    rpc.mockImplementation(async (name: string) => {
      if (name === "get_daily_board") return { data: [...top, me], error: null };
      if (name === "get_weekly_board") return { data: [], error: null };
      return { data: null, error: null };
    });
    const { default: LeaderboardPage } = await import("@/pages/LeaderboardPage");
    render(
      <HelmetProvider><MemoryRouter><LeaderboardPage /></MemoryRouter></HelmetProvider>,
    );
    await waitFor(() => expect(screen.getAllByTestId("board-today-row")).toHaveLength(21));
    const rows = screen.getAllByTestId("board-today-row");
    expect(rows[20]).toHaveAttribute("data-pinned", "1");
    expect(rows[20]).toHaveAttribute("data-me", "1");
    expect(rows[1]).toHaveTextContent("Player ABC0");
    expect(screen.getByTestId("board-subtitle")).not.toHaveTextContent(/player/i);
    expect(screen.getByTestId("board-name-nudge")).toBeInTheDocument();
    expect(screen.getAllByTestId("board-level")[0]).toHaveTextContent("Intense");
  });

  it("says so when nobody is on the board", async () => {
    rpc.mockImplementation(async () => ({ data: [], error: null }));
    const { default: LeaderboardPage } = await import("@/pages/LeaderboardPage");
    render(<HelmetProvider><MemoryRouter><LeaderboardPage /></MemoryRouter></HelmetProvider>);
    await waitFor(() => expect(screen.getByTestId("board-empty")).toBeInTheDocument());
  });
});

describe("All Time board", () => {
  beforeEach(() => rpc.mockReset());
  it("shows the All Time tab with total points and days played", async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === "get_alltime_board") {
        return { data: [{ rank_position: 1, row_key: "abc0000001", display_name: "Rosa", points: "41.5", days_played: 12, is_me: false, total_ranked: 1 }], error: null };
      }
      return { data: [], error: null };
    });
    const { default: LeaderboardPage } = await import("@/pages/LeaderboardPage");
    const { fireEvent } = await import("@testing-library/react");
    render(<HelmetProvider><MemoryRouter><LeaderboardPage /></MemoryRouter></HelmetProvider>);
    await waitFor(() => expect(screen.getByTestId("board-tab-all")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("board-tab-all"));
    await waitFor(() => expect(screen.getAllByTestId("board-all-row")).toHaveLength(1));
    expect(screen.getByTestId("board-all-row")).toHaveTextContent("12 days");
    expect(rpc).toHaveBeenCalledWith("get_alltime_board", expect.objectContaining({ p_puzzle_number: expect.any(Number) }));
  });

  it("counts every Daily like the You page and returns no ids", () => {
    const sql = readFileSync(resolve(process.cwd(), "drizzle/migrations/0066_alltime_board_counts_every_daily.sql"), "utf8");
    expect(sql).toContain("public.whoop_points_all(NULL)");
    expect(sql).toContain("public.board_hidden");
    const ret = sql.slice(sql.indexOf("RETURNS TABLE"), sql.indexOf("LANGUAGE"));
    expect(ret).not.toMatch(/visitor_id|user_id/);
  });
});

describe("leaderboard SQL", () => {
  const sql = readFileSync(resolve(process.cwd(), "drizzle/migrations/0062_leaderboards.sql"), "utf8");
  it("ranks only ticketed results and never returns ids", () => {
    expect(sql).toContain("WHERE x.server_ms IS NOT NULL");
    expect(sql).toMatch(/RETURNS TABLE\(rank_position integer, row_key text, display_name text,\s+rounds_solved/);
    const boardReturns = sql.match(/FUNCTION public\.get_(daily|weekly)_board\([^)]*\)\s*RETURNS TABLE\([\s\S]*?\)\s*LANGUAGE/g) ?? [];
    expect(boardReturns).toHaveLength(2);
    for (const r of boardReturns) {
      expect(r.slice(r.indexOf("RETURNS"))).not.toMatch(/visitor_id|user_id/);
    }
  });
});
