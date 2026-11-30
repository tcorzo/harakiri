import type { Direction } from "@harakiri/input";
import { describe, expect, it } from "vitest";

import { toEntry } from "../data/entry";
import { shelfCardKey } from "../shelf/keys";
import { playKey } from "../stage/destinations";
import type { Move } from "../stage/moves";
import { idOf, rawEpisode, rawSeason, rawSeries } from "../test/items";
import { askedStill, openingSeason, seasonRowId, selectKey, seriesMove } from "./series";
import type { SeriesPlace } from "./series";

const series = rawSeries(1);
const specials = toEntry(rawSeason(series, 0));
const season1 = toEntry(rawSeason(series, 1));
const season2 = toEntry(rawSeason(series, 2));
const seasons = [season1, season2, specials];

const s2e1 = toEntry(rawEpisode(rawSeason(series, 2), 1));
const special = toEntry(rawEpisode(rawSeason(series, 0), 1));

const still = (season: typeof season1, id = s2e1.id): string =>
  shelfCardKey(seasonRowId(season), id);

const lead = still(season1);
const place: SeriesPlace = { from: "shows", lead };

describe(seriesMove, () => {
  it.each<[string, Direction, string | null, SeriesPlace, Move]>([
    ["Play goes up to the destination it opened over", "up", playKey, place, ["a-dest-shows"]],
    ["Play stays put going left", "left", playKey, place, "stay"],
    ["Play stays put going right", "right", playKey, place, "stay"],
    ["Play goes down to the season select", "down", playKey, place, [selectKey]],
    ["the select goes up to Play", "up", selectKey, place, [playKey]],
    ["the select goes down to the season's lead", "down", selectKey, place, [lead]],
    [
      "the select with no episodes leaves Down to the search",
      "down",
      selectKey,
      { ...place, lead: null },
      null,
    ],
    ["the select stays put going left", "left", selectKey, place, "stay"],
    ["the select stays put going right", "right", selectKey, place, "stay"],
    ["a still goes up to the select", "up", lead, place, [selectKey]],
    ["a still leaves sideways to the row", "right", lead, place, null],
    ["a key the page does not own is the spatial search's", "down", "a-dest-shows", place, null],
  ])("%s", (_name, direction, key, at, move) => {
    expect(seriesMove(direction, key, at)).toStrictEqual(move);
  });
});

describe(openingSeason, () => {
  it("opens on the season holding the still it arrives on", () => {
    expect(openingSeason(seasons, still(season2), null)).toBe(season2);
  });

  it("opens on Next up's season when it arrives on Play", () => {
    expect(openingSeason(seasons, playKey, s2e1)).toBe(season2);
  });

  it("opens on the first season with nothing to go on", () => {
    expect(openingSeason(seasons, undefined, null)).toBe(season1);
  });

  it("ignores a still of a season the series does not have", () => {
    expect(openingSeason(seasons, shelfCardKey("season-gone", s2e1.id), null)).toBe(season1);
  });
});

describe(askedStill, () => {
  it("is the episode's still in its season, a special in Specials", () => {
    expect(askedStill(seasons, idOf(series), special)).toBe(still(specials, special.id));
  });

  it("is nothing for a lookup that failed", () => {
    expect(askedStill(seasons, idOf(series), null)).toBeUndefined();
  });

  it("is nothing for an item that is not an episode", () => {
    expect(askedStill(seasons, idOf(series), season2)).toBeUndefined();
  });

  it("is nothing for another series' episode", () => {
    const other = toEntry(rawEpisode(rawSeason(rawSeries(2), 2), 1));

    expect(askedStill(seasons, idOf(series), other)).toBeUndefined();
  });
});
