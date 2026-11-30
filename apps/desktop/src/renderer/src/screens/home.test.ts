import type { Direction } from "@harakiri/input";
import { ItemId } from "@harakiri/jellyfin";
import { describe, expect, it } from "vitest";

import { shelfCardKey, shelfRowKey } from "../shelf/keys";
import { destinationKey, detailsKey, playKey, settingsKey } from "../stage/destinations";
import type { Move } from "../stage/moves";
import { carouselFilmKey, homeMove, homeRowIds } from "./home";
import type { HomePlace } from "./home";

const card = (row: string, n: number): string =>
  shelfCardKey(row, ItemId.parse(String(n).padStart(32, "0")));

const firstRow = homeRowIds.recent;

/** Three films on the stage, the second on it, and Recently Added the first row. */
const holding: HomePlace = { holding: true, bar: carouselFilmKey(1), filmCount: 3, firstRow };

const overRows: HomePlace = { ...holding, holding: false };

/** One film on the stage, or none: no bar. */
const single: HomePlace = { ...holding, bar: null, filmCount: 1 };

const bare: HomePlace = { ...single, firstRow: null };

describe(homeMove, () => {
  it.each<{
    readonly name: string;
    readonly from: string | null;
    readonly press: Direction;
    readonly place: HomePlace;
    readonly move: Move;
  }>([
    {
      name: "up from Play is the search mark",
      from: playKey,
      press: "up",
      place: holding,
      move: [destinationKey("search")],
    },
    {
      name: "up from Details is Shows",
      from: detailsKey,
      press: "up",
      place: holding,
      move: [destinationKey("shows")],
    },
    {
      name: "down from Play is the film on stage",
      from: playKey,
      press: "down",
      place: holding,
      move: [carouselFilmKey(1)],
    },
    {
      name: "down from Play with no bar is the first row",
      from: playKey,
      press: "down",
      place: single,
      move: [shelfRowKey(firstRow)],
    },
    {
      name: "down from Play with no bar and no rows is the spatial search's",
      from: playKey,
      press: "down",
      place: bare,
      move: null,
    },
    { name: "left of Play is nowhere", from: playKey, press: "left", place: holding, move: "stay" },
    {
      name: "right of Details is nowhere",
      from: detailsKey,
      press: "right",
      place: holding,
      move: "stay",
    },
    {
      name: "right of Play is Details, the spatial search's",
      from: playKey,
      press: "right",
      place: holding,
      move: null,
    },
    {
      name: "the bar ends at its first film",
      from: carouselFilmKey(0),
      press: "left",
      place: holding,
      move: "stay",
    },
    {
      name: "the bar ends at its last film",
      from: carouselFilmKey(2),
      press: "right",
      place: holding,
      move: "stay",
    },
    {
      name: "along the bar is the spatial search's",
      from: carouselFilmKey(1),
      press: "left",
      place: holding,
      move: null,
    },
    {
      name: "up from the bar is Play",
      from: carouselFilmKey(1),
      press: "up",
      place: holding,
      move: [playKey],
    },
    {
      name: "down from the bar is the first row",
      from: carouselFilmKey(1),
      press: "down",
      place: holding,
      move: [shelfRowKey(firstRow)],
    },
    {
      name: "down from the crane is Play, or the first row with no Play",
      from: destinationKey("home"),
      press: "down",
      place: holding,
      move: [playKey, shelfRowKey(firstRow)],
    },
    {
      name: "down from the cog is Play, or the first row with no Play",
      from: settingsKey,
      press: "down",
      place: holding,
      move: [playKey, shelfRowKey(firstRow)],
    },
    {
      name: "down from the crane over the rows is the spatial search's",
      from: destinationKey("home"),
      press: "down",
      place: overRows,
      move: null,
    },
    {
      name: "up from the crane is nowhere this rule knows",
      from: destinationKey("home"),
      press: "up",
      place: holding,
      move: null,
    },
    {
      name: "up from the first row is the film on stage, then Play",
      from: card(firstRow, 1),
      press: "up",
      place: overRows,
      move: [carouselFilmKey(1), playKey],
    },
    {
      name: "up from the first row with no bar is Play",
      from: card(firstRow, 1),
      press: "up",
      place: single,
      move: [playKey],
    },
    {
      name: "up from a later row is the spatial search's",
      from: card(homeRowIds.shows, 1),
      press: "up",
      place: overRows,
      move: null,
    },
    {
      name: "down from the first row is the spatial search's",
      from: card(firstRow, 1),
      press: "down",
      place: overRows,
      move: null,
    },
    { name: "nothing focused", from: null, press: "down", place: holding, move: null },
  ])("$name", ({ from, press, place, move }) => {
    expect(homeMove(press, from, place)).toStrictEqual(move);
  });
});
