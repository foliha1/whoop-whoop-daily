import React from "react";
import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/deferredWork", () => ({ afterFirstContent: () => () => {} }));
vi.mock("@/lib/launch", () => ({ useUmbrella: () => true }));
vi.mock("@/components/MainTabBar", () => ({ MainTabBarHost: () => null }));
vi.mock("@/components/SpookGhost", () => ({ default: () => null }));
vi.mock("@/components/SnowFall", () => ({ default: () => null }));
vi.mock("@/components/Holo100Splash", () => ({ default: () => null }));
vi.mock("@/pages/MultiplayerPage", () => ({ default: () => <div>Home loaded</div> }));

import App from "@/App";

describe("application title provider", () => {
  it("renders its root head and page without an external HelmetProvider", async () => {
    window.history.replaceState({}, "", "/");
    const view = render(<App />);
    await waitFor(() => expect(view.getByText("Home loaded")).toBeInTheDocument());
    await waitFor(() => expect(document.querySelector('link[rel="manifest"][data-rh="true"]')).not.toBeNull());
  });
});