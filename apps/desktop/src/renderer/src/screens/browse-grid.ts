import { match } from "ts-pattern";

import type { Entry } from "../data/entry";
import { alphabet, initialOf } from "../shelf/helpers";
import { shelfCardKey } from "../shelf/keys";
import { isTopLineKey } from "../stage/destinations";
import type { Move, MoveRule } from "../stage/moves";

/** Titles on one printed line of the grid. */
const columns = 7;

const letterPrefix = "a-letter-";

export const letterKey = (letter: string): string => `${letterPrefix}${letter}`;

const letterOf = (key: string | null): string | null =>
  key?.startsWith(letterPrefix) === true ? key.slice(letterPrefix.length) : null;

/** A run of titles under one head: In progress, or every title A to Z. */
export interface Shelf {
  readonly id: string;
  readonly name: string;
  readonly entries: readonly Entry[];
}

/** One printed line of the grid: up to seven titles, numbered down the whole page. */
export interface Line {
  readonly index: number;
  readonly shelf: Shelf;
  /** The shelf's first line carries the shelf's head with it. */
  readonly first: boolean;
  readonly entries: readonly Entry[];
}

/** Where a card sits: its line on the page, and its column on that line. */
export interface Place {
  readonly line: number;
  readonly column: number;
}

/** The page of posters as the d-pad reads it. */
export interface GridModel {
  /** In progress, then A to Z, cut into lines; a shelf with no titles has none. */
  readonly lines: readonly Line[];
  /** Where each card's key sits. */
  readonly places: ReadonlyMap<string, Place>;
  /** The shelf the rail jumps through. */
  readonly all: Shelf;
  /** The key above the grid's first line: the screen's destination on the top line. */
  readonly top: string;
}

const linesOf = (shelves: readonly Shelf[]): readonly Line[] =>
  shelves
    .flatMap((shelf) =>
      Array.from({ length: Math.ceil(shelf.entries.length / columns) }, (_, at) => ({
        shelf,
        first: at === 0,
        entries: shelf.entries.slice(at * columns, (at + 1) * columns),
      }))
    )
    .map((line, index) => ({ ...line, index }));

export const gridOf = ({
  started,
  all,
  top,
}: {
  readonly started: Shelf;
  readonly all: Shelf;
  readonly top: string;
}): GridModel => {
  const lines = linesOf([started, all]);

  const places = new Map(
    lines.flatMap((line) =>
      line.entries.map((entry, column): readonly [string, Place] => [
        shelfCardKey(line.shelf.id, entry.id),
        { line: line.index, column },
      ])
    )
  );

  return { lines, places, all, top };
};

/** The first title filed under `letter` or after it, and the last title when none is. */
export const firstWith = (all: Shelf, letter: string): Entry | undefined =>
  all.entries.find((entry) => initialOf(entry.sortName) >= letter) ?? all.entries.at(-1);

/**
 * The rail's Up and Down: the nearest letter some title files under, before or after `letter`. It
 * is chosen here, not by the spatial search: a lit letter grows over its neighbours, so the search
 * measures it overlapping the next letter and passes it by. Down past the last such letter holds;
 * Up past the first is the spatial search's (the top line).
 */
const railMove = (direction: "up" | "down", letter: string, all: Shelf): Move => {
  const live = new Set(all.entries.map((entry) => initialOf(entry.sortName)));
  const at = alphabet.indexOf(letter);
  const onward = direction === "down" ? alphabet.slice(at + 1) : alphabet.slice(0, at).toReversed();
  const next = onward.find((candidate) => live.has(candidate));

  if (next !== undefined) {
    return [letterKey(next)];
  }

  return direction === "down" ? "stay" : null;
};

/** The card in `column` of `line`, or its last card when the line is shorter. */
const cardOn = (line: Line, column: number): Move => {
  const entry = line.entries[Math.min(column, line.entries.length - 1)];

  return entry === undefined ? null : [shelfCardKey(line.shelf.id, entry.id)];
};

/**
 * The grid's d-pad, on its flat lines:
 * - Up and Down move a line, in the same column, clamped to the line's length. Up from the first
 *   line reaches the top line, and Down at the foot holds, so the rail is entered only from the left.
 * - Left from a first column enters the rail at the title's letter.
 * - Right from a letter jumps to its first title, as Enter does.
 * - Up and Down on the rail step to the next letter with titles (`railMove`).
 * - Down from the top line enters the grid at its first title.
 */
export const browseMove: MoveRule<GridModel> = (direction, key, grid) => {
  const letter = letterOf(key);

  if (letter !== null) {
    return match(direction)
      .returnType<Move>()
      .with("up", "down", (vertical) => railMove(vertical, letter, grid.all))
      .with("right", () => {
        const entry = firstWith(grid.all, letter);

        return entry === undefined ? null : [shelfCardKey(grid.all.id, entry.id)];
      })
      .with("left", () => null)
      .exhaustive();
  }

  // Down from the top line enters the grid at its first title: the rail's # stands a little higher
  // than the first line, so the spatial search would pick it.
  if (key !== null && isTopLineKey(key) && direction === "down") {
    const [first] = grid.lines;

    return first === undefined ? null : cardOn(first, 0);
  }

  const place = key === null ? undefined : grid.places.get(key);
  const entry = place === undefined ? undefined : grid.lines[place.line]?.entries[place.column];

  if (place === undefined || entry === undefined) {
    return null;
  }

  return match(direction)
    .returnType<Move>()
    .with("left", () => (place.column === 0 ? [letterKey(initialOf(entry.sortName))] : null))
    .with("up", () => {
      const above = grid.lines[place.line - 1];

      return above === undefined ? [grid.top] : cardOn(above, place.column);
    })
    .with("down", () => {
      const below = grid.lines[place.line + 1];

      return below === undefined ? "stay" : cardOn(below, place.column);
    })
    .with("right", () => null)
    .exhaustive();
};
