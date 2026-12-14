import { ItemId } from "@harakiri/jellyfin";
import { describe, expect, it } from "vitest";

import { backMove } from "./back";

const personId = ItemId.parse("00000000000000000000000000000001");

describe(backMove, () => {
  it("leaves a title page through history when something is behind it", () => {
    expect(backMove({ route: "title", from: "shows", canGoBack: true })).toStrictEqual({
      do: "history-back",
    });
  });

  it("leaves a deep-linked title page for the destination it names", () => {
    expect(backMove({ route: "title", from: "shows", canGoBack: false })).toStrictEqual({
      do: "go",
      destination: "shows",
    });
  });

  it("drops the person on search", () => {
    expect(
      backMove({ route: "destination", destination: "search", person: personId, focusKey: "a-x" })
    ).toStrictEqual({ do: "drop-person", person: personId });
  });

  it("goes Home from the top line of another destination", () => {
    expect(
      backMove({
        route: "destination",
        destination: "movies",
        person: null,
        focusKey: "a-dest-movies",
      })
    ).toStrictEqual({ do: "go", destination: "home" });
  });

  it("asks to leave from Home's top line", () => {
    expect(
      backMove({ route: "destination", destination: "home", person: null, focusKey: "a-settings" })
    ).toStrictEqual({ do: "leave" });
  });

  it("asks to leave from the crane on Home", () => {
    expect(
      backMove({ route: "destination", destination: "home", person: null, focusKey: "a-dest-home" })
    ).toStrictEqual({ do: "leave" });
  });

  it("returns to Play from elsewhere on Home", () => {
    expect(
      backMove({
        route: "destination",
        destination: "home",
        person: null,
        focusKey: "a-card|home-recent|x",
      })
    ).toStrictEqual({ do: "focus", key: "a-play" });
  });

  it("climbs from Play to the crane", () => {
    expect(
      backMove({ route: "destination", destination: "home", person: null, focusKey: "a-play" })
    ).toStrictEqual({ do: "focus", key: "a-dest-home" });
  });

  it("climbs from a card to its destination on the top line", () => {
    expect(
      backMove({
        route: "destination",
        destination: "shows",
        person: null,
        focusKey: "a-card|x|y",
      })
    ).toStrictEqual({ do: "focus", key: "a-dest-shows" });
  });
});
