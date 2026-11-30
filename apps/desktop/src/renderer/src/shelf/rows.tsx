import type { ServerUrl } from "@harakiri/jellyfin";
import { FocusContext, useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";
import { noop } from "es-toolkit";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";

import type { Entry } from "../data/entry";
import type { Person } from "../data/queries";
import { rootRem } from "../ui/marks";
import { useReducedMotion } from "../ui/reduced-motion";
import { cardGapRem } from "./cards";
import type { RowPreset } from "./cards";
import { shelfCardKey, shelfRowKey, shelfRowOfCard } from "./keys";

/** The red tab of a section head: a fine rule, as tall as the type. */
export const HeadTab = () => (
  <span aria-hidden="true" className="bg-band block h-[1.25em] w-[0.3125rem] shrink-0" />
);

/** A section head as a programme sets it: the fine red tab and the name (`ui/stage-type.css`). */
export const ShelfHead = ({ children }: { readonly children: ReactNode }) => (
  <h2 className="stage-head text-paper m-0 flex items-center gap-4">
    <HeadTab />
    {children}
  </h2>
);

/** The height of a row's head. */
export const rowHeadRem = 3;

/**
 * A row's head as a programme sets it: the red tab and the name, and nothing after. Counts and the
 * hairline that led to them are gone: the row itself shows how much is in it.
 */
export const RowHead = ({ name }: { readonly name: string }) => (
  <header className="pr-safe-x flex items-center" style={{ height: `${rowHeadRem}rem` }}>
    <ShelfHead>{name}</ShelfHead>
  </header>
);

/** Room at each end of a row for the focused card's lift and growth. */
const edgeRem = 1.5;

/**
 * The cards on screen, plus the focused card's neighbours on both sides. A smooth scroll trails a
 * held key's autorepeat, and norigin can only move to a mounted card, so without these a press
 * past the last mounted card is lost.
 */
export const aroundFocus = (range: Range, focused: number): number[] => {
  const shown = defaultRangeExtractor(range);
  const from = Math.max(0, focused - range.overscan);
  const to = Math.min(range.count - 1, focused + range.overscan);
  const near = Array.from({ length: Math.max(0, to - from + 1) }, (_, at) => from + at);

  return [...new Set([...shown, ...near])].toSorted((a, b) => a - b);
};

export interface CardTrackProps {
  readonly rowId: string;
  readonly entries: readonly Entry[];
  readonly preset: RowPreset;
  readonly server: ServerUrl;
  readonly onFocusEntry: (entry: Entry, rowId: string) => void;
  readonly onPressEntry: (entry: Entry, rowId: string) => void;
  /** The card the row opens on, before any focus reaches it: a season opens on Next up. */
  readonly startIndex?: number;
}

/**
 * A row of cards that slides so the focused card leads, and stops once the last card is in view. A
 * real library puts thousands of titles in one row, so only the cards in view and the focused
 * card's neighbours are mounted.
 */
const CardTrackView = ({
  rowId,
  entries,
  preset: { Card, pitchRem, heightRem },
  server,
  onFocusEntry,
  onPressEntry,
  startIndex = 0,
}: CardTrackProps) => {
  const { ref, focusKey } = useFocusable<object, HTMLDivElement>({
    focusKey: shelfRowKey(rowId),
    saveLastFocusedChild: true,
  });

  const rem = rootRem();
  const [focused, setFocused] = useState(startIndex);
  const rangeExtractor = useCallback((range: Range) => aroundFocus(range, focused), [focused]);
  const reduced = useReducedMotion();

  // oxlint-disable-next-line react/incompatible-library -- no React Compiler in this build, so the virtualizer's unmemoizable API is fine
  const virtualizer = useVirtualizer({
    horizontal: true,
    count: entries.length,
    getScrollElement: () => ref.current,
    estimateSize: () => (pitchRem - cardGapRem) * rem,
    gap: cardGapRem * rem,
    overscan: 4,
    rangeExtractor,
    paddingStart: edgeRem * rem,
    paddingEnd: edgeRem * rem,
    scrollPaddingStart: edgeRem * rem,
    initialRect: { width: window.innerWidth, height: 400 },
    // The row opens in place on its lead, rather than sliding to it.
    initialOffset: () => startIndex * pitchRem * rem,
  });

  return (
    <FocusContext.Provider value={focusKey}>
      {/*
       * The lifted card's shadow needs 5rem under the row; the negative margin keeps the layout's
       * 1.5rem. With the 1.5rem above the cards, that is the track's room (trackRoomRem).
       */}
      <div ref={ref} className="-mb-14 -ml-6 overflow-hidden pt-6 pb-20">
        <div
          className="relative"
          style={{ width: virtualizer.getTotalSize(), height: `${heightRem}rem` }}
        >
          {virtualizer.getVirtualItems().map((item) => {
            const entry = entries[item.index];

            if (entry === undefined) {
              return null;
            }

            return (
              <div
                key={entry.id}
                className="absolute top-0 left-0"
                style={{ transform: `translateX(${item.start}px)` }}
              >
                <Card
                  entry={entry}
                  server={server}
                  focusKey={shelfCardKey(rowId, entry.id)}
                  onFocus={() => {
                    setFocused(item.index);
                    virtualizer.scrollToIndex(item.index, {
                      align: "start",
                      behavior: reduced ? "auto" : "smooth",
                    });
                    onFocusEntry(entry, rowId);
                  }}
                  onPress={() => {
                    onPressEntry(entry, rowId);
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </FocusContext.Provider>
  );
};

/** Memoized on stable props, so moving within one row re-renders none of the others. */
export const CardTrack = memo(CardTrackView);

/** A name in search: set as a line of type, with no frame. Jellyfin puts a role only on each credit. */
const NamePlate = ({
  person,
  focusKey,
  onFocus,
  onPress,
}: {
  readonly person: Person;
  readonly focusKey: string;
  readonly onFocus: () => void;
  readonly onPress: () => void;
}) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey, onFocus });

  return (
    <button
      ref={ref}
      type="button"
      data-af="line"
      onClick={onPress}
      className="text-paper-dim flex h-[5rem] w-[22rem] shrink-0 flex-col justify-center px-4 text-left"
    >
      <span className="text-body truncate font-[560]">{person.name}</span>
    </button>
  );
};

const peopleTrackRem = 6;

const PeopleTrackView = ({
  rowId,
  people,
  onFocusPerson,
  onPressPerson,
}: {
  readonly rowId: string;
  readonly people: readonly Person[];
  readonly onFocusPerson: (rowId: string) => void;
  readonly onPressPerson: (person: Person) => void;
}) => {
  const { ref, focusKey } = useFocusable<object, HTMLDivElement>({
    focusKey: shelfRowKey(rowId),
    saveLastFocusedChild: true,
  });

  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref} className="flex items-center gap-6" style={{ height: `${peopleTrackRem}rem` }}>
        {people.map((person) => (
          <NamePlate
            key={person.id}
            person={person}
            focusKey={shelfCardKey(rowId, person.id)}
            onFocus={() => {
              onFocusPerson(rowId);
            }}
            onPress={() => {
              onPressPerson(person);
            }}
          />
        ))}
      </div>
    </FocusContext.Provider>
  );
};

export const PeopleTrack = memo(PeopleTrackView);

/** A row in a stack: a row of cards, or the names search found. */
export type StackRow =
  | {
      readonly id: string;
      readonly name: string;
      readonly entries: readonly Entry[];
      readonly preset: RowPreset;
    }
  | { readonly id: string; readonly name: string; readonly people: readonly Person[] };

/** Whether a row has anything to show: a stack leaves out a row with no cards. */
export const hasCards = (row: StackRow): boolean =>
  ("people" in row ? row.people.length : row.entries.length) > 0;

/** The card in `row` whose key is `key`, as an index, or undefined when the row does not hold it. */
const indexOfCard = (row: StackRow, key: string | undefined): number | undefined => {
  if (key === undefined || "people" in row || shelfRowOfCard(key) !== row.id) {
    return undefined;
  }

  const at = row.entries.findIndex((entry) => shelfCardKey(row.id, entry.id) === key);

  return at === -1 ? undefined : at;
};

/** How a screen sets its stack of rows. */
export interface StackLayout {
  /** Between one row's track and the next row's head. */
  readonly gapRem: number;
  /** Where the active row's top rests, below the stack's own top. */
  readonly anchorRem: number;
  /**
   * Where the stack waits while no row is active: below the screen, dimmed (Home, under its
   * carousel), or in place at full strength (Search, beside its keyboard).
   */
  readonly idle: "below" | "in-place";
  readonly slideMs: number;
}

/** Between a row's head and its track (`gap-5`). */
const headGapRem = 1.25;

/** What a track adds round its cards: 1.5rem above them, and the shadow's room below, less the overlap. */
const trackRoomRem = 3;

const rowHeightOf = (row: StackRow): number =>
  "people" in row ? peopleTrackRem : row.preset.heightRem;

/** The top of row `index` in the stack: every row above it with its head, room and gap. */
const rowTop = (rows: readonly StackRow[], index: number, gapRem: number): number =>
  rows
    .slice(0, Math.max(0, index))
    .reduce(
      (top, row) => top + rowHeightOf(row) + rowHeadRem + headGapRem + trackRoomRem + gapRem,
      0
    );

/**
 * Whether focus is travelling: it reached a new row before the last row's glide ended, as a held
 * d-pad does (a row every 120 ms against a 700 ms glide). While it travels the stack jumps with
 * focus, so the focused card never sits off screen; the glide returns once focus rests in a row.
 */
interface Travel {
  readonly travelling: boolean;
  /**
   * Called as focus enters a card or person in `rowId`, with the screen's own focus handler. While
   * focus travels, both render before the event returns, so the stack has jumped by the time focus
   * has moved: a frame later, the focused card would already sit off screen for that frame.
   */
  readonly moved: (rowId: string, focused: () => void) => void;
}

const useTravel = (slideMs: number): Travel => {
  const [travelling, setTravelling] = useState(false);

  // The row focus last entered, and when.
  const last = useRef<{ row: string | null; at: number }>({
    row: null,
    at: Number.NEGATIVE_INFINITY,
  });

  const rest = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(rest.current);
    },
    []
  );

  const moved = useCallback(
    (rowId: string, focused: () => void) => {
      if (rowId === last.current.row) {
        focused();

        return;
      }

      const now = performance.now();
      const travels = now - last.current.at < slideMs;

      last.current = { row: rowId, at: now };
      window.clearTimeout(rest.current);
      rest.current = window.setTimeout(() => {
        setTravelling(false);
      }, slideMs);

      if (!travels) {
        focused();

        return;
      }

      flushSync(() => {
        setTravelling(true);
        focused();
      });
    },
    [slideMs]
  );

  return { travelling, moved };
};

/**
 * Rows set one under another, which slide so the active row rests at the layout's anchor. Rows above
 * it fade out, and the pictures of rows below it dim, so the active row leads. A row with no cards
 * is left out, so a row that fills or empties later never moves which row is active.
 */
const RowStackView = ({
  rows: every,
  activeRow,
  openAt,
  layout: { gapRem, anchorRem, idle, slideMs },
  server,
  onFocusEntry,
  onPressEntry,
  onFocusPerson = noop,
  onPressPerson = noop,
}: {
  readonly rows: readonly StackRow[];
  /** The id of the row focus is in; null while focus is elsewhere on the screen. */
  readonly activeRow: string | null;
  /** The card a return lands on (`useArrival`): its row mounts scrolled to it. */
  readonly openAt?: string;
  readonly layout: StackLayout;
  readonly server: ServerUrl;
  readonly onFocusEntry: (entry: Entry, rowId: string) => void;
  readonly onPressEntry: (entry: Entry, rowId: string) => void;
  readonly onFocusPerson?: (rowId: string) => void;
  readonly onPressPerson?: (person: Person) => void;
}) => {
  const rows = every.filter(hasCards);
  const active = rows.findIndex((row) => row.id === activeRow);
  const waiting = active === -1;

  const shift =
    waiting && idle === "below" ? "100vh" : `${anchorRem - rowTop(rows, active, gapRem)}rem`;

  const dimBelow = !waiting || idle === "below";

  const { travelling, moved } = useTravel(slideMs);

  const focusEntry = useCallback(
    (entry: Entry, rowId: string) => {
      moved(rowId, () => {
        onFocusEntry(entry, rowId);
      });
    },
    [moved, onFocusEntry]
  );

  const focusPerson = useCallback(
    (rowId: string) => {
      moved(rowId, () => {
        onFocusPerson(rowId);
      });
    },
    [moved, onFocusPerson]
  );

  return (
    <div
      className="ease-curtain flex flex-col transition-transform"
      style={{
        gap: `${gapRem}rem`,
        transform: `translateY(${shift})`,
        transitionDuration: travelling ? "0ms" : `${slideMs}ms`,
      }}
    >
      {rows.map((row, i) => (
        <section
          key={row.id}
          aria-label={row.name}
          className={`flex flex-col gap-5 transition-opacity [&_img]:transition-opacity [&_img]:duration-500 ${
            i < active ? "opacity-0 duration-150" : "opacity-100 duration-500"
          } ${dimBelow && i > active ? "[&_img]:opacity-50" : ""}`}
        >
          <RowHead name={row.name} />
          {"people" in row ? (
            <PeopleTrack
              rowId={row.id}
              people={row.people}
              onFocusPerson={focusPerson}
              onPressPerson={onPressPerson}
            />
          ) : (
            <CardTrack
              rowId={row.id}
              entries={row.entries}
              preset={row.preset}
              server={server}
              onFocusEntry={focusEntry}
              onPressEntry={onPressEntry}
              startIndex={indexOfCard(row, openAt)}
            />
          )}
        </section>
      ))}
    </div>
  );
};

export const RowStack = memo(RowStackView);
