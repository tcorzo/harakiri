import type { Direction } from "@harakiri/input";
import { describe, expect, it } from "vitest";

import { toEntry } from "../data/entry";
import type { Entry } from "../data/entry";
import { shelfCardKey } from "../shelf/keys";
import { playKey } from "../stage/destinations";
import type { Move } from "../stage/moves";
import { idOf, rawEpisode, rawSeason, rawSeries } from "../test/items";
import { seasonRowId, selectKey, seriesArrival, seriesMove } from "./series";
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

describe(seriesArrival, () => {
  const other = toEntry(rawEpisode(rawSeason(rawSeries(2), 2), 1));
  const seriesId = idOf(series);

  it.each<
    [
      string,
      {
        readonly left?: string;
        readonly asked?: Entry;
        readonly next?: Entry;
        readonly seasons?: readonly Entry[];
      },
      string | undefined,
      Entry | undefined,
    ]
  >([
    ["the still it was left on, in its season", { left: still(season2) }, still(season2), season2],
    [
      "where it was left, over the episode asked for",
      { left: still(season2), asked: special },
      still(season2),
      season2,
    ],
    [
      "Play, where it was left, in Next up's season",
      { left: playKey, next: s2e1 },
      playKey,
      season2,
    ],
    [
      "the episode asked for, a special in Specials",
      { asked: special, next: s2e1 },
      still(specials, special.id),
      specials,
    ],
    ["Next up's season when no episode was asked for", { next: s2e1 }, undefined, season2],
    [
      "Next up's season for an item that is not an episode",
      { asked: season2, next: s2e1 },
      undefined,
      season2,
    ],
    ["the first season for another series' episode", { asked: other }, undefined, season1],
    [
      "the first season for a still of a season the series does not have",
      { left: shelfCardKey("season-gone", s2e1.id) },
      shelfCardKey("season-gone", s2e1.id),
      season1,
    ],
    ["no season for a series without any", { seasons: [], next: s2e1 }, undefined, undefined],
  ])("%s", (_name, { left, asked, next = null, seasons: listed = seasons }, key, season) => {
    expect(seriesArrival({ seriesId, seasons: listed, next, left, asked })).toStrictEqual({
      key,
      season,
    });
  });
});
