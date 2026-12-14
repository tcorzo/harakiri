import { describe, expect, it } from "vitest";

import { useReturns } from "./returns";

describe("Returns", () => {
  it("starts Home on Play", () => {
    expect(useReturns.getState().to.home).toBe("a-play");
  });

  it("keeps the focus a destination was left on", () => {
    useReturns.getState().leave("movies", "k");

    expect(useReturns.getState().to.movies).toBe("k");
  });

  it("forgets a destination's focus", () => {
    useReturns.getState().leave("movies", "k");
    useReturns.getState().forget("movies");

    expect(useReturns.getState().to.movies).toBeUndefined();
  });
});
