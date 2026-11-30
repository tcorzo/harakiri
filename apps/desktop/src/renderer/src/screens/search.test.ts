import type { Direction } from "@harakiri/input";
import { ItemId } from "@harakiri/jellyfin";
import { describe, expect, it } from "vitest";

import { shelfCardKey, shelfRowKey } from "../shelf/keys";
import { destinationKey } from "../stage/destinations";
import type { Move } from "../stage/moves";
import { keyCapKey } from "../ui/keyboard";
import { fieldKey, keyboardKey, rowIds, searchMove } from "./search";
import type { SearchPlace } from "./search";

const card = (row: string): string => shelfCardKey(row, ItemId.parse("1".padStart(32, "0")));

const found: SearchPlace = { rows: [rowIds.films, rowIds.people] };
const one: SearchPlace = { rows: [rowIds.films] };
const nothing: SearchPlace = { rows: [] };

describe(searchMove, () => {
  it.each<{
    readonly name: string;
    readonly from: string | null;
    readonly press: Direction;
    readonly place: SearchPlace;
    readonly move: Move;
  }>([
    {
      name: "right off a line's last key reaches the results",
      from: keyCapKey(keyboardKey, 0, 9),
      press: "right",
      place: found,
      move: [shelfRowKey(rowIds.films), shelfRowKey(rowIds.people)],
    },
    {
      name: "right off the bottom line's last key reaches the results",
      from: keyCapKey(keyboardKey, 3, 3),
      press: "right",
      place: found,
      move: [shelfRowKey(rowIds.films), shelfRowKey(rowIds.people)],
    },
    {
      name: "right off the board with no results is the board's",
      from: keyCapKey(keyboardKey, 0, 9),
      press: "right",
      place: nothing,
      move: null,
    },
    {
      name: "right inside the board is the spatial search's",
      from: keyCapKey(keyboardKey, 0, 3),
      press: "right",
      place: found,
      move: null,
    },
    {
      name: "up from the field is Search",
      from: fieldKey,
      press: "up",
      place: found,
      move: [destinationKey("search")],
    },
    {
      name: "up from the top row is Search",
      from: card(rowIds.films),
      press: "up",
      place: found,
      move: [destinationKey("search")],
    },
    {
      name: "up from a lower row is the spatial search's",
      from: card(rowIds.people),
      press: "up",
      place: found,
      move: null,
    },
    {
      name: "down from the last row holds",
      from: card(rowIds.people),
      press: "down",
      place: found,
      move: "stay",
    },
    {
      name: "down from a single row holds",
      from: card(rowIds.films),
      press: "down",
      place: one,
      move: "stay",
    },
    {
      name: "down from a higher row is the spatial search's",
      from: card(rowIds.films),
      press: "down",
      place: found,
      move: null,
    },
    {
      name: "a row that is not shown is not the foot",
      from: card(rowIds.shows),
      press: "down",
      place: found,
      move: null,
    },
    { name: "nothing focused", from: null, press: "up", place: found, move: null },
  ])("$name", ({ from, press, place, move }) => {
    expect(searchMove(press, from, place)).toStrictEqual(move);
  });
});
