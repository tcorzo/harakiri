import type { Direction } from "@harakiri/input";
import { describe, expect, it } from "vitest";

import { playKey } from "../stage/destinations";
import type { Move } from "../stage/moves";
import { audioKey, filmMove, startKey, subtitlesKey } from "./film";
import type { FilmPlace } from "./film";

const begun: FilmPlace = { from: "movies", quiet: [startKey, audioKey, subtitlesKey] };
const fresh: FilmPlace = { from: "home", quiet: [subtitlesKey] };

describe(filmMove, () => {
  it.each<[string, Direction, string | null, FilmPlace, Move]>([
    ["Play goes up to the destination it opened over", "up", playKey, begun, ["a-dest-movies"]],
    ["Play stays put going left", "left", playKey, begun, "stay"],
    ["Play stays put going right", "right", playKey, fresh, "stay"],
    [
      "Play goes down to the quiet line",
      "down",
      playKey,
      begun,
      [startKey, audioKey, subtitlesKey],
    ],
    ["the quiet line goes up to Play", "up", subtitlesKey, begun, [playKey]],
    ["the quiet line goes right along itself", "right", startKey, begun, [audioKey]],
    ["the quiet line goes left along itself", "left", subtitlesKey, begun, [audioKey]],
    ["the quiet line stops at its left end", "left", startKey, begun, "stay"],
    ["the quiet line stops at its right end", "right", subtitlesKey, begun, "stay"],
    ["the quiet line holds going down", "down", audioKey, begun, "stay"],
    ["a key the page does not own is the spatial search's", "up", "a-dest-movies", begun, null],
    ["nothing focused is the spatial search's", "down", null, fresh, null],
  ])("%s", (_name, direction, key, place, move) => {
    expect(filmMove(direction, key, place)).toStrictEqual(move);
  });
});
