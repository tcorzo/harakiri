import { describe, expect, it } from "vitest";

import { applyMove } from "./moves";

describe(applyMove, () => {
  it("leaves a null move to the spatial search", () => {
    expect(applyMove(null)).toBe(false);
  });

  it("takes a stay without moving", () => {
    expect(applyMove("stay")).toBe(true);
  });

  it("does not take a move to keys that are not mounted", () => {
    expect(applyMove(["a-nowhere"])).toBe(false);
  });
});
