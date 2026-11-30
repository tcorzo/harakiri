import { ItemId } from "@harakiri/jellyfin";
import { describe, expect, it } from "vitest";

import { isShelfCardKey, shelfCardKey, shelfRowKey, shelfRowOfCard } from "./keys";

const film = ItemId.parse("0123456789abcdef0123456789abcdef");

describe("shelf focus keys", () => {
  it("names a row and a card in the stage's strings, and tells a card's key from the rest", () => {
    expect(shelfRowKey("home-recent")).toBe("a-row|home-recent");
    expect(shelfCardKey("home-recent", film)).toBe(
      "a-card|home-recent|0123456789abcdef0123456789abcdef"
    );
    expect(
      [shelfCardKey("r", film), shelfRowKey("r"), "a-play", null].map(isShelfCardKey)
    ).toStrictEqual([true, false, false, false]);
  });

  it("reads the row a card's key sits in, and nothing from any other key", () => {
    expect(
      [shelfCardKey("found-films", film), shelfRowKey("found-films"), "a-play", null].map(
        shelfRowOfCard
      )
    ).toStrictEqual(["found-films", null, null, null]);
  });
});
