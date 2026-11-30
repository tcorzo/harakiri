import type { Direction } from "@harakiri/input";
import { describe, expect, it } from "vitest";

import { toEntry } from "../data/entry";
import type { Entry } from "../data/entry";
import { shelfCardKey } from "../shelf/keys";
import { destinationKey, settingsKey } from "../stage/destinations";
import type { Move } from "../stage/moves";
import { browseMove, gridOf, letterKey } from "./browse-grid";
import type { Shelf } from "./browse-grid";

const entry = (n: number, sortName: string): Entry =>
  toEntry({ Id: String(n).padStart(32, "0"), Name: sortName, SortName: sortName, Type: "Movie" });

/** Three started titles: one short line. */
const started: Shelf = {
  id: "started",
  name: "In progress",
  entries: [1, 2, 3].map((n) => entry(n, `A ${n}`)),
};

/** Sixteen titles, A then B: lines of seven, seven and two. */
const all: Shelf = {
  id: "all",
  name: "All",
  entries: Array.from({ length: 16 }, (_, at) => entry(at + 11, `${at < 8 ? "A" : "B"} ${at}`)),
};

const startedCard = (at: number): string =>
  shelfCardKey(started.id, started.entries[at]?.id ?? entry(0, "").id);

const allCard = (at: number): string =>
  shelfCardKey(all.id, all.entries[at]?.id ?? entry(0, "").id);

const top = destinationKey("movies");
const grid = gridOf({ started, all, top });

describe(browseMove, () => {
  it.each<{
    readonly name: string;
    readonly from: string | null;
    readonly press: Direction;
    readonly move: Move;
  }>([
    {
      name: "up from All's first line into In progress, same column",
      from: allCard(1),
      press: "up",
      move: [startedCard(1)],
    },
    {
      name: "up from All's first line into a short In progress, clamped",
      from: allCard(5),
      press: "up",
      move: [startedCard(2)],
    },
    {
      name: "down from In progress into All, same column",
      from: startedCard(2),
      press: "down",
      move: [allCard(2)],
    },
    {
      name: "down onto a short last line, clamped to its last title",
      from: allCard(12),
      press: "down",
      move: [allCard(15)],
    },
    { name: "down a line on one shelf", from: allCard(3), press: "down", move: [allCard(10)] },
    { name: "up a line on one shelf", from: allCard(15), press: "up", move: [allCard(8)] },
    { name: "down at the foot holds", from: allCard(14), press: "down", move: "stay" },
    {
      name: "up from the grid's first line reaches the top line",
      from: startedCard(0),
      press: "up",
      move: [top],
    },
    {
      name: "left from a first column enters the rail at its letter",
      from: allCard(7),
      press: "left",
      move: [letterKey("A")],
    },
    {
      name: "left from a later column is the spatial search's",
      from: allCard(8),
      press: "left",
      move: null,
    },
    {
      name: "right on a card is the spatial search's",
      from: allCard(0),
      press: "right",
      move: null,
    },
    {
      name: "right on a letter jumps to its first title",
      from: letterKey("B"),
      press: "right",
      move: [allCard(8)],
    },
    {
      name: "right on a letter past every title jumps to the last",
      from: letterKey("C"),
      press: "right",
      move: [allCard(15)],
    },
    {
      name: "down on a letter steps to the next letter with titles",
      from: letterKey("A"),
      press: "down",
      move: [letterKey("B")],
    },
    {
      name: "up on a letter steps to the one before with titles, over empty ones",
      from: letterKey("E"),
      press: "up",
      move: [letterKey("B")],
    },
    {
      name: "down on the last letter with titles holds",
      from: letterKey("B"),
      press: "down",
      move: "stay",
    },
    {
      name: "up from the first letter with titles is the spatial search's",
      from: letterKey("A"),
      press: "up",
      move: null,
    },
    {
      name: "left on a letter is the spatial search's",
      from: letterKey("A"),
      press: "left",
      move: null,
    },
    {
      name: "down from the top line enters the grid at its first title, never the rail",
      from: top,
      press: "down",
      move: [startedCard(0)],
    },
    {
      name: "down from the cog enters the grid too",
      from: settingsKey,
      press: "down",
      move: [startedCard(0)],
    },
    { name: "along the top line is the spatial search's", from: top, press: "right", move: null },
    { name: "nothing focused", from: null, press: "down", move: null },
    { name: "a key off the grid", from: "a-play", press: "down", move: null },
  ])("$name", ({ from, press, move }) => {
    expect(browseMove(press, from, grid)).toStrictEqual(move);
  });

  it("starts at All when nothing is in progress", () => {
    const alone = gridOf({ started: { ...started, entries: [] }, all, top });

    expect(alone.lines.map((line) => line.entries.length)).toStrictEqual([7, 7, 2]);
    expect(browseMove("up", allCard(3), alone)).toStrictEqual([top]);
  });
});
