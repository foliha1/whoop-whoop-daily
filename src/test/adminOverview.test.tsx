import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("recharts", async () => {
  const Stub = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { ResponsiveContainer: Stub, LineChart: Stub, BarChart: Stub, Line: Stub, Bar: Stub, XAxis: Stub, YAxis: Stub, Tooltip: Stub };
});

import { AdminOverviewView, pct, type Overview } from "@/components/AdminOverview";
import { isPreviewHost } from "@/lib/previewHost";
import { FONT_FAMILY, FONT_FAMILY_UI } from "@/lib/tokens";

const data = JSON.parse(readFileSync(resolve(__dirname, "fixtures-admin-overview.json"), "utf8")) as Overview;

describe("Admin overview", () => {
  it("shows lifetime players by format, returns, list, sharing, sources and trend", () => {
    render(<AdminOverviewView data={data} hideMine onHideMineChange={() => {}} onTagBrowser={() => {}} />);
    expect(screen.getByText("1,589")).toBeInTheDocument();
    expect(screen.getByText("unique players")).toBeInTheDocument();
    expect(within(screen.getByText("played 2 or more").parentElement!).getByText("164")).toBeInTheDocument();
    expect(screen.getByText(/played all three/)).toBeInTheDocument();
    expect(screen.getByText("18 of 108 came back on Nov 19", { exact: false })).toBeInTheDocument();
    // Email list shows one tile: total WW: Updates contacts (a dash until loaded).
    expect(within(screen.getByText("email contacts").parentElement!).getByText("–")).toBeInTheDocument();
    expect(within(screen.getByText("cart clicks today").parentElement!).getByText("0")).toBeInTheDocument();
    const playlin = screen.getByText("playlin.io").closest("tr")!;
    expect(within(playlin).getByText("0 · 0%")).toBeInTheDocument();
    expect(screen.getByText("Together players")).toBeInTheDocument();
    expect(screen.getByText("24 admin and test browsers left out")).toBeInTheDocument();
  });

  it("shows the total WW: Updates contacts in the email list", () => {
    const withContacts = { ...data, contacts: { total: 2345, unconfirmed: 7 } } as Overview;
    render(<AdminOverviewView data={withContacts} hideMine onHideMineChange={() => {}} onTagBrowser={() => {}} />);
    expect(within(screen.getByText("email contacts").parentElement!).getByText("2,345")).toBeInTheDocument();
  });

  it("shows today's activity from today's trend row", () => {
    render(<AdminOverviewView data={data} hideMine onHideMineChange={() => {}} onTagBrowser={() => {}} />);
    expect(screen.getByRole("heading", { name: "Today so far" })).toBeInTheDocument();
    const daily = (data.trend.find((d) => d.day === data.today)?.daily ?? 0).toLocaleString();
    expect(screen.getByText(new RegExp(`^Daily ${daily} · Solo`))).toBeInTheDocument();
    // A report from before the accounts migration shows dashes, never zeros.
    expect(screen.getByText("new accounts today").previousSibling!.textContent).toBe("–");
  });

  it("counts new accounts apart from the reminder list", () => {
    const today = data.trend.find((d) => d.day === data.today)!;
    const withAccounts = {
      ...data,
      pending_today: 2,
      list: { ...data.list, accounts: 93 },
      trend: data.trend.map((d) => ({ ...d, players: d.daily + 1, accounts: d === today ? 3 : 1, reminders: 0 })),
      sources: data.sources.map((s) => ({ ...s, accounts: s.source === "playlin.io" ? 4 : 0 })),
    } as Overview;
    render(<AdminOverviewView data={withAccounts} hideMine onHideMineChange={() => {}} onTagBrowser={() => {}} />);
    const tile = screen.getByText("new accounts today").parentElement!;
    expect(within(tile).getByText("3")).toBeInTheDocument();
    expect(within(tile).getByText("2 asked for a code but didn't finish")).toBeInTheDocument();
    expect(within(screen.getByText("accounts").parentElement!).getByText("93")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Accounts" })).toBeInTheDocument();
    expect(screen.getByText("New accounts")).toBeInTheDocument();
  });

  it("lets an admin show everyone or tag this browser", () => {
    const onHide = vi.fn();
    const onTag = vi.fn();
    render(<AdminOverviewView data={data} hideMine onHideMineChange={onHide} onTagBrowser={onTag} />);
    fireEvent.click(screen.getByLabelText("Hide my activity"));
    expect(onHide).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "This Is Me" }));
    expect(onTag).toHaveBeenCalledWith(true);
  });

  it("uses Friend for headers and Geist for content and controls", () => {
    render(<AdminOverviewView data={data} hideMine onHideMineChange={() => {}} onTagBrowser={() => {}} />);
    expect(screen.getByRole("heading", { name: "Growth" })).toHaveStyle({ fontFamily: FONT_FAMILY });
    expect(screen.getByText("1,589")).toHaveStyle({ fontFamily: FONT_FAMILY_UI });
    expect(screen.getByRole("button", { name: "This Is Me" })).toHaveStyle({ fontFamily: FONT_FAMILY_UI });
  });

  it("rounds rates and never divides by zero", () => {
    expect(pct(18, 108)).toBe("17%");
    expect(pct(0, 0)).toBe("–");
  });
});

describe("Preview hosts", () => {
  it("skips Lovable previews but counts the public game and local runs", () => {
    expect(isPreviewHost("id-preview--a1be2228.lovable.app")).toBe(true);
    expect(isPreviewHost("a1be2228.lovableproject.com")).toBe(true);
    expect(isPreviewHost("whoop-whoop.lovable.app")).toBe(false);
    expect(isPreviewHost("whoop-whoop.com")).toBe(false);
    expect(isPreviewHost("localhost")).toBe(false);
  });
});
