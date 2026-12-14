import type { ServerUrl } from "@harakiri/jellyfin";
import { useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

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
import { destinationKey, destinationName } from "../stage/destinations";
import { useOpenTitle } from "../stage/navigate";
import { useArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { currentFocusKey, focusFirst } from "../ui/focus";
import { rootRem } from "../ui/marks";
import { useReducedMotion } from "../ui/reduced-motion";
import { browseMove, firstWith, gridOf, letterKey } from "./browse-grid";
import type { Shelf } from "./browse-grid";

type Kind = "movies" | "shows";

/** Each screen's two shelves, by the ids their cards' keys carry. */
export const shelfIds = {
  movies: { started: "films-started", all: "films-all" },
  shows: { started: "shows-started", all: "shows-all" },
} as const satisfies Record<Kind, { readonly started: string; readonly all: string }>;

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
  started,
  all,
}: {
  readonly kind: Kind;
  readonly server: ServerUrl;
  readonly started: Shelf;
  readonly all: Shelf;
}) => {
  const openTitle = useOpenTitle();

  const grid = useMemo(
    () => gridOf({ started, all, top: destinationKey(kind) }),
    [started, all, kind]
  );

  const { lines, places } = grid;
  const [firstLine] = lines;
  const leadEntry = firstLine?.entries[0];

  const firstKey =
    firstLine === undefined || leadEntry === undefined
      ? undefined
      : shelfCardKey(firstLine.shelf.id, leadEntry.id);

  // Back from a title reopens the grid on the line the owner left; a card that has gone takes the
  // first card, and with no titles at all focus stays on the top line.
  const arrival = useArrival(kind, firstKey ?? destinationKey(kind));

  const [focusLine, setFocusLine] = useState(
    () => (arrival === undefined ? undefined : places.get(arrival)?.line) ?? 0
  );

  const [lit, setLit] = useState<Entry | null>(null);

  const viewport = useRef<HTMLDivElement>(null);
  const shown = lit ?? all.entries[0] ?? null;
  const reduced = useReducedMotion();
  const rem = rootRem();

  // The letters some title files under: the rail's live letters.
  const initials = useMemo(
    () => new Set(all.entries.map((entry) => initialOf(entry.sortName))),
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
    (line: number) => {
      setFocusLine(line);
      virtualizer.scrollToIndex(line, {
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

  /** Focuses `key`; a card whose line is not mounted yet has its line brought, and takes focus there. */
  const focusCard = useCallback(
    (key: string): boolean => {
      if (focusFirst(key)) {
        return true;
      }

      const place = places.get(key);

      if (place === undefined) {
        return false;
      }

      pending.current = key;
      bringLine(place.line);

      return true;
    },
    [bringLine, places]
  );

  const onFocusEntry = useCallback(
    (key: string, entry: Entry) => {
      setLit(entry);
      const place = places.get(key);

      if (place !== undefined) {
        bringLine(place.line);
      }
    },
    [bringLine, places]
  );

  const onJump = useCallback(
    (letter: string) => {
      const entry = firstWith(all, letter);

      if (entry !== undefined) {
        focusCard(shelfCardKey(all.id, entry.id));
      }
    },
    [all, focusCard]
  );

  // A letter under focus brings its line to the horizon and lights its first title, so the jump is seen first.
  const onFocusLetter = useCallback(
    (letter: string) => {
      const entry = firstWith(all, letter);
      const place = entry === undefined ? undefined : places.get(shelfCardKey(all.id, entry.id));

      if (entry !== undefined && place !== undefined) {
        setLit(entry);
        bringLine(place.line);
      }
    },
    [all, bringLine, places]
  );

  useNavigationGuard((direction) => {
    const move = browseMove(direction, currentFocusKey(), grid);

    return move === null ? false : move === "stay" || move.some(focusCard);
  });

  const here = shown === null ? null : initialOf(shown.sortName);
  const original = shown?.originalTitle ?? null;
  const art = shown?.backdrop ?? null;

  return (
    <main aria-label={destinationName[kind]} className="absolute inset-0">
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
          {shown.overview === null ? null : (
            <p className="text-body text-paper-dim m-0 line-clamp-2 max-w-[60ch]">
              {shown.overview}
            </p>
          )}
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
            present={initials.has(letter)}
            current={letter === here}
            onJump={onJump}
            onFocus={onFocusLetter}
          />
        ))}
      </nav>
    </main>
  );
};

/** The films alone say which are started. */
const Films = () => {
  const ctx = useSignedIn();
  const { data: films } = useSuspenseQuery(filmsQuery(ctx));

  const started = useMemo(
    () => ({
      id: shelfIds.movies.started,
      name: "In progress",
      entries: films.filter((film) => film.progress !== null),
    }),
    [films]
  );

  const all = useMemo(
    () => ({ id: shelfIds.movies.all, name: "All movies", entries: films }),
    [films]
  );

  return <Grid kind="movies" server={ctx.server} started={started} all={all} />;
};

/** A show is started when Continue Watching holds one of its episodes. */
const Shows = () => {
  const ctx = useSignedIn();

  const [shows, continuing] = useSuspenseQueries({
    queries: [showsQuery(ctx), continueWatchingQuery(ctx)],
  });

  const started = useMemo(
    () => ({
      id: shelfIds.shows.started,
      name: "In progress",
      entries: showsInProgress(shows.data, continuing.data),
    }),
    [shows.data, continuing.data]
  );

  const all = useMemo(
    () => ({ id: shelfIds.shows.all, name: "All shows", entries: shows.data }),
    [shows.data]
  );

  return <Grid kind="shows" server={ctx.server} started={started} all={all} />;
};

/**
 * Movies or Shows: every title as a poster on one programme page, in progress first, then A–Z,
 * with a vertical letter rail in the left margin that jumps.
 */
export const Browse = ({ kind }: { readonly kind: Kind }) =>
  kind === "movies" ? <Films /> : <Shows />;
