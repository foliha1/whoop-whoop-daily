import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SoloStartCard from "@/components/SoloStartCard";

describe("Solo start card How to Play link", () => {
  it("opens How to Play from a small link instead of gating Solo", () => {
    const onHowTo = vi.fn();
    render(<SoloStartCard level="normal" onPick={() => {}} onHowTo={onHowTo} />);
    fireEvent.click(screen.getByTestId("solo-start-howto"));
    expect(onHowTo).toHaveBeenCalledOnce();
  });

  it("shows no link when none is wired", () => {
    render(<SoloStartCard level="normal" onPick={() => {}} />);
    expect(screen.queryByTestId("solo-start-howto")).toBeNull();
  });
});
