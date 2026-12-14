import type { Direction } from "@harakiri/input";
import type { ServerUrl } from "@harakiri/jellyfin";
import { getCurrentFocusKey, useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { match } from "ts-pattern";

import { programmeNotes } from "../data/entry";
import type { Entry } from "../data/entry";
import { continueWatchingQuery, filmsQuery, showsQuery } from "../data/queries";
import { useSignedIn } from "../data/session";
import { useNavigationGuard } from "../input/handlers";
import { PosterCard } from "../shelf/cards";
import { alphabet, initialOf, showsInProgress } from "../shelf/helpers";
import { shelfCardKey } from "../shelf/keys";
import { NotesLine } from "../shelf/notes";
import { aroundFocus, RowHead } from "../shelf/rows";
import { destinationKey } from "../stage/destinations";
import { useOpenTitle } from "../stage/navigate";
import { useArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { focusFirst } from "../ui/focus";
import { rootRem } from "../ui/marks";
import { useReducedMotion } from "../ui/reduced-motion";

type Kind = "movies" | "shows";

const columns = 7;
const letterPrefix = "a-letter-";
const letterKey = (letter: string): string => `${letterPrefix}${letter}`;

interface Shelf {
  readonly id: string;
  readonly name: string;
  readonly entries: readonly Entry[];
  /** The A–Z shelf is the one the rail jumps through. */
  readonly index: boolean;
}

/** One printed line of the grid: up to seven titles, numbered down the whole page. */
interface Line {
  readonly index: number;
  readonly shelf: Shelf;
  /** The shelf's first line carries the shelf's head with it. */
  readonly first: boolean;
  /** Where the line starts on its shelf. */
  readonly from: number;
  readonly entries: readonly Entry[];
}

/** Where a card sits: its shelf's place on the page, its place on the shelf, and its line. */
interface Place {
  readonly shelf: number;
  readonly at: number;
  readonly line: Line;
}

/** In progress, then A to Z, each in the server's order. A shelf with no titles is left out. */
const shelvesOf = (started: Shelf, all: Shelf): readonly Shelf[] =>
  [started, all].filter(({ entries }) => entries.length > 0);

const linesOf = (shelves: readonly Shelf[]): readonly Line[] => {
  const lines: Line[] = [];

  for (const shelf of shelves) {
    for (let at = 0; at < shelf.entries.length; at += columns) {
      lines.push({
        index: lines.length,
        shelf,
        first: at === 0,
        from: at,
        entries: shelf.entries.slice(at, at + columns),
      });
    }
  }

  return lines;
};

/**
 * What a press on a card does when the grid answers it rather than norigin: a card to bring to
 * the horizon and focus, a key to focus outright, hold where it is, or pass it on.
 */
type Step =
  | { readonly to: "card"; readonly key: string }
  | { readonly to: "focus"; readonly key: string }
  | { readonly to: "hold" }
  | { readonly to: "pass" };

const pass: Step = { to: "pass" };

const cardOn = (shelf: Shelf, entry: Entry | undefined): Step =>
  entry === undefined ? pass : { to: "card", key: shelfCardKey(shelf.id, entry.id) };

/**
 * Up a line on the shelf; from a shelf's first line, the shelf above's last line in the same
 * column (or its last title); from the grid's first line, the destination on the top line.
 */
const stepUp = (shelves: readonly Shelf[], kind: Kind, from: number, at: number): Step => {
  const shelf = shelves[from];

  if (shelf === undefined) {
    return pass;
  }

  if (at >= columns) {
    return cardOn(shelf, shelf.entries[at - columns]);
  }

  const prev = shelves[from - 1];

  if (prev === undefined) {
    return { to: "focus", key: destinationKey(kind) };
  }

  const lastLine = prev.entries.length - 1 - ((prev.entries.length - 1) % columns);

  return cardOn(prev, prev.entries[Math.min(lastLine + at, prev.entries.length - 1)]);
};

/**
 * Down stays in the grid: a short last line takes its last title, a shelf's last line goes to the
 * next shelf in the same column, and the grid's foot holds, so the rail is only entered from the
 * left.
 */
const stepDown = (shelves: readonly Shelf[], from: number, at: number): Step => {
  const shelf = shelves[from];

  if (shelf === undefined) {
    return pass;
  }

  if (at - (at % columns) + columns < shelf.entries.length) {
    return cardOn(shelf, shelf.entries[Math.min(at + columns, shelf.entries.length - 1)]);
  }

  const next = shelves[from + 1];

  return next === undefined
    ? { to: "hold" }
    : cardOn(next, next.entries[Math.min(at % columns, next.entries.length - 1)]);
};

/** Left from a first column enters the rail at the title's letter; Right is norigin's. */
const stepFrom = (
  shelves: readonly Shelf[],
  kind: Kind,
  place: Place,
  direction: Direction
): Step => {
  const entry = shelves[place.shelf]?.entries[place.at];

  if (entry === undefined) {
    return pass;
  }

  return match(direction)
    .with("left", () =>
      place.at % columns === 0
        ? ({ to: "focus", key: letterKey(initialOf(entry.sortName)) } as const)
        : pass
    )
    .with("up", () => stepUp(shelves, kind, place.shelf, place.at))
    .with("down", () => stepDown(shelves, place.shelf, place.at))
    .with("right", () => pass)
    .exhaustive();
};

const LetterView = ({
  letter,
  present,
  current,
  onJump,
  onFocus,
}: {
  readonly letter: string;
  readonly present: boolean;
  readonly current: boolean;
  readonly onJump: (letter: string) => void;
  readonly onFocus: (letter: string) => void;
}) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({
    focusKey: letterKey(letter),
    focusable: present,
    onFocus: () => {
      onFocus(letter);
    },
  });

  let tone = "text-paper-faint font-[500] opacity-40";

  if (present) {
    tone = current ? "text-paper font-[660]" : "text-paper-dim font-[540]";
  }

  return (
    <button
      ref={ref}
      type="button"
      aria-label={present ? `Jump to ${letter}` : `${letter}, no titles`}
      aria-current={current ? "location" : undefined}
      aria-disabled={!present}
      tabIndex={present ? undefined : -1}
      onClick={() => {
        if (present) {
          onJump(letter);
        }
      }}
      // The letter the lit title files under reads in full paper and heavier, the rest dim; focus
      // is the Dock's, grown from the letter itself.
      data-af="letter"
      className={`stretch-condensed flex h-[1.375rem] w-[2.5rem] items-center justify-center text-[1.25rem] leading-none ${tone}`}
    >
      {letter}
    </button>
  );
};

const Letter = memo(LetterView);

const GridCardView = ({
  entry,
  shelf,
  server,
  onFocusEntry,
  onPressEntry,
}: {
  readonly entry: Entry;
  readonly shelf: string;
  readonly server: ServerUrl;
  readonly onFocusEntry: (key: string, entry: Entry) => void;
  readonly onPressEntry: (entry: Entry) => void;
}) => {
  const key = shelfCardKey(shelf, entry.id);

  return (
    <PosterCard
      entry={entry}
      server={server}
      focusKey={key}
      onFocus={() => {
        onFocusEntry(key, entry);
      }}
      onPress={() => {
        onPressEntry(entry);
      }}
    />
  );
};

const GridCard = memo(GridCardView);

/** Room above the focused line for its lift and its mark, in rem. */
const leadRem = 1.5;

/** A poster's height (13.5rem at 2:3), a shelf head with its gap, and the gap between lines, in rem. */
const posterRem = 20.25;
const headRem = 3 + 1.5;
const lineGapRem = 2.5;

/**
 * The page of posters and its rail. The focused title lights the stage above. The grid moves a
 * whole line at a time under a fixed horizon: a line above the focused one is gone, never cut, as
 * the library's rows are. A real library runs to thousands of titles, so only the lines in view and
 * the focused line's neighbours are mounted.
 */
const Grid = ({
  kind,
  server,
  shelves,
}: {
  readonly kind: Kind;
  readonly server: ServerUrl;
  readonly shelves: readonly Shelf[];
}) => {
  const openTitle = useOpenTitle();
  const lines = useMemo(() => linesOf(shelves), [shelves]);

  const placeOfKey = useMemo(
    () =>
      new Map(
        lines.flatMap((line) => {
          const shelf = shelves.indexOf(line.shelf);

          return line.entries.map((entry, column): readonly [string, Place] => [
            shelfCardKey(line.shelf.id, entry.id),
            { shelf, at: line.from + column, line },
          ]);
        })
      ),
    [lines, shelves]
  );

  const [lead] = shelves;
  const leadEntry = lead?.entries[0];

  const firstKey =
    lead === undefined || leadEntry === undefined ? undefined : shelfCardKey(lead.id, leadEntry.id);

  // Back from a title reopens the grid on the line the owner left; a card that has gone takes the
  // first card, and with no titles at all focus stays on the top line.
  const arrival = useArrival(kind, firstKey ?? destinationKey(kind));

  const [focusLine, setFocusLine] = useState(
    () => (arrival === undefined ? undefined : placeOfKey.get(arrival)?.line.index) ?? 0
  );

  const all = shelves.find((shelf) => shelf.index);
  const [lit, setLit] = useState<Entry | null>(null);

  const viewport = useRef<HTMLDivElement>(null);
  const shown = lit ?? all?.entries[0] ?? null;
  const reduced = useReducedMotion();
  const rem = rootRem();

  const present = useMemo(
    () => new Set((all?.entries ?? []).map((entry) => initialOf(entry.sortName))),
    [all]
  );

  const heightOf = useCallback(
    (index: number): number => ((lines[index]?.first ?? false) ? headRem + posterRem : posterRem),
    [lines]
  );

  const rangeExtractor = useCallback((range: Range) => aroundFocus(range, focusLine), [focusLine]);

  // oxlint-disable-next-line react/incompatible-library -- no React Compiler in this build, so the virtualizer's unmemoizable API is fine
  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => viewport.current,
    estimateSize: (index) => heightOf(index) * rem,
    gap: lineGapRem * rem,
    overscan: 2,
    rangeExtractor,
    paddingStart: leadRem * rem,
    // Room below the last line, so it too can come up to the horizon.
    paddingEnd: 0.4 * window.innerHeight,
    scrollPaddingStart: leadRem * rem,
    initialRect: { width: window.innerWidth, height: window.innerHeight },
    initialOffset: () =>
      Array.from({ length: focusLine }, (_, index) => heightOf(index) + lineGapRem).reduce(
        (sum, h) => sum + h,
        0
      ) * rem,
  });

  // The line's top (or its shelf's head, on a shelf's first line) comes to the horizon.
  const bringLine = useCallback(
    (line: Line) => {
      setFocusLine(line.index);
      virtualizer.scrollToIndex(line.index, {
        align: "start",
        behavior: reduced ? "auto" : "smooth",
      });
    },
    [virtualizer, reduced]
  );

  // A card asked for before its line was mounted takes focus once the line is.
  const pending = useRef<string | null>(null);

  useEffect(() => {
    if (pending.current !== null && focusFirst(pending.current)) {
      pending.current = null;
    }
  });

  const focusCard = useCallback(
    (key: string): boolean => {
      if (focusFirst(key)) {
        return true;
      }

      const place = placeOfKey.get(key);

      if (place === undefined) {
        return false;
      }

      pending.current = key;
      bringLine(place.line);

      return true;
    },
    [bringLine, placeOfKey]
  );

  const onFocusEntry = useCallback(
    (key: string, entry: Entry) => {
      setLit(entry);
      const place = placeOfKey.get(key);

      if (place !== undefined) {
        bringLine(place.line);
      }
    },
    [bringLine, placeOfKey]
  );

  const firstWith = useCallback(
    (letter: string): Entry | undefined =>
      all?.entries.find((entry) => initialOf(entry.sortName) >= letter) ?? all?.entries.at(-1),
    [all]
  );

  const onJump = useCallback(
    (letter: string) => {
      const entry = firstWith(letter);

      if (entry !== undefined && all !== undefined) {
        focusCard(shelfCardKey(all.id, entry.id));
      }
    },
    [all, firstWith, focusCard]
  );

  // A letter under focus brings its line to the horizon and lights its first title, so the jump is seen first.
  const onFocusLetter = useCallback(
    (letter: string) => {
      const entry = firstWith(letter);

      const place =
        entry === undefined || all === undefined
          ? undefined
          : placeOfKey.get(shelfCardKey(all.id, entry.id));

      if (entry !== undefined && place !== undefined) {
        setLit(entry);
        bringLine(place.line);
      }
    },
    [all, bringLine, firstWith, placeOfKey]
  );

  // Right from a letter jumps to its first title, as Enter does; a card's presses are `stepFrom`'s.
  useNavigationGuard((direction) => {
    const key = getCurrentFocusKey();

    if (direction === "right" && key.startsWith(letterPrefix)) {
      onJump(key.slice(letterPrefix.length));

      return true;
    }

    const place = placeOfKey.get(key);

    if (place === undefined) {
      return false;
    }

    return match(stepFrom(shelves, kind, place, direction))
      .with({ to: "card" }, ({ key: card }) => focusCard(card))
      .with({ to: "focus" }, ({ key: other }) => focusFirst(other))
      .with({ to: "hold" }, () => true)
      .with({ to: "pass" }, () => false)
      .exhaustive();
  });

  const here = shown === null ? null : initialOf(shown.sortName);
  const original = shown?.originalTitle ?? null;
  const art = shown?.backdrop ?? null;

  return (
    <div className="absolute inset-0">
      <Backdrop url={art === null ? null : backdropUrl(server, art)} />
      <InkField deep />
      {shown === null ? null : (
        <section
          aria-label={shown.title}
          className="left-safe-x absolute top-[calc(var(--spacing-safe-y)+6rem)] z-10 flex flex-col gap-4"
        >
          <TitleMark entry={shown} server={server} size="slim" />
          <NotesLine
            facts={[...(original === null ? [] : [{ text: original }]), ...programmeNotes(shown)]}
            seen={shown.played}
          />
          <p className="text-body text-paper-dim m-0 line-clamp-2 max-w-[60ch]">{shown.overview}</p>
        </section>
      )}
      <div ref={viewport} className="absolute inset-x-0 top-[25rem] bottom-0 overflow-hidden">
        <div data-shelves="" className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const line = lines[item.index];

            if (line === undefined) {
              return null;
            }

            // A shelf's first line is its region, named by the head it carries.
            const LineTag = line.first ? "section" : "div";

            return (
              <LineTag
                key={line.index}
                ref={virtualizer.measureElement}
                aria-label={line.first ? line.shelf.name : undefined}
                data-index={item.index}
                data-line={line.index}
                // The grid stands 1.5rem in from the safe edge, so the first column's lift clears the rail.
                className={`absolute top-0 left-[calc(var(--spacing-safe-x)+1.5rem)] flex flex-col gap-6 transition-opacity ${
                  line.index < focusLine ? "opacity-0 duration-150" : "opacity-100 duration-500"
                }`}
                style={{ transform: `translateY(${item.start}px)` }}
              >
                {line.first ? <RowHead name={line.shelf.name} /> : null}
                <div className="grid w-max grid-cols-7 gap-x-8">
                  {line.entries.map((entry) => (
                    <GridCard
                      key={entry.id}
                      entry={entry}
                      shelf={line.shelf.id}
                      server={server}
                      onFocusEntry={onFocusEntry}
                      onPressEntry={openTitle}
                    />
                  ))}
                </div>
              </LineTag>
            );
          })}
        </div>
      </div>
      <nav
        aria-label="Jump to a letter"
        className="absolute top-[26.5rem] left-[calc(var(--spacing-safe-x)-3rem)] flex flex-col"
      >
        {alphabet.map((letter) => (
          <Letter
            key={letter}
            letter={letter}
            present={present.has(letter)}
            current={letter === here}
            onJump={onJump}
            onFocus={onFocusLetter}
          />
        ))}
      </nav>
    </div>
  );
};

/** The films alone say which are started. */
const Films = () => {
  const ctx = useSignedIn();
  const { data: films } = useSuspenseQuery(filmsQuery(ctx));

  const shelves = useMemo(
    () =>
      shelvesOf(
        {
          id: "films-started",
          name: "In progress",
          entries: films.filter((film) => film.progress !== null),
          index: false,
        },
        { id: "films-all", name: "All movies", entries: films, index: true }
      ),
    [films]
  );

  return <Grid kind="movies" server={ctx.server} shelves={shelves} />;
};

/** A show is started when Continue Watching holds one of its episodes. */
const Shows = () => {
  const ctx = useSignedIn();

  const [shows, continuing] = useSuspenseQueries({
    queries: [showsQuery(ctx), continueWatchingQuery(ctx)],
  });

  const shelves = useMemo(
    () =>
      shelvesOf(
        {
          id: "shows-started",
          name: "In progress",
          entries: showsInProgress(shows.data, continuing.data),
          index: false,
        },
        { id: "shows-all", name: "All shows", entries: shows.data, index: true }
      ),
    [shows.data, continuing.data]
  );

  return <Grid kind="shows" server={ctx.server} shelves={shelves} />;
};

/**
 * Movies or Shows: every title as a poster on one programme page, in progress first, then A–Z,
 * with a vertical letter rail in the left margin that jumps.
 */
export const Browse = ({ kind }: { readonly kind: Kind }) =>
  kind === "movies" ? <Films /> : <Shows />;
