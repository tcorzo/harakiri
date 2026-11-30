import { ItemId } from "@harakiri/jellyfin";
import { describe, expect, it } from "vitest";

import { useReturns } from "./returns";

const title = ItemId.parse("0000000000000000000000000000000a");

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

  it("keeps the focus a title page was left on", () => {
    useReturns.getState().leaveTitle(title, "a-card|season-x|y");

    expect(useReturns.getState().titles[title]).toBe("a-card|season-x|y");
  });

  it("forgets a title page's focus", () => {
    useReturns.getState().leaveTitle(title, "k");
    useReturns.getState().forgetTitle(title);

    expect(useReturns.getState().titles[title]).toBeUndefined();
  });
});
