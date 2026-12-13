import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import DailyFrame from "@/components/DailyFrame";
import DailyShapeRule from "@/components/DailyShapeRule";

// Felix sunset the border pattern on every page and size (13 Dec 2026).
describe("border pattern sunset", () => {
  it("draws no pattern strips in frames or on their own", () => {
    const { container } = render(<><DailyFrame><p>hi</p></DailyFrame><DailyShapeRule /></>);
    expect(container.querySelectorAll(".daily-shape-rule")).toHaveLength(0);
  });
});
