import type { Direction } from "@harakiri/input";
import type { ServerUrl } from "@harakiri/jellyfin";
import {
  FocusContext,
  getCurrentFocusKey,
  useFocusable,
} from "@noriginmedia/norigin-spatial-navigation";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { Entry } from "../data/entry";
import {
  continueWatchingQuery,
  featuredQuery,
  filmsQuery,
  recentQuery,
  showsQuery,
} from "../data/queries";
import { useSignedIn } from "../data/session";
import { useNavigationGuard } from "../input/handlers";
import { LauncherCard, launcherAddKey } from "../launcher/launcher-card";
import { heroHoldMs, useHeroCycle } from "../library/hero-cycle";
import { StagePlayAction, StageQuietAction } from "../shelf/actions";
import { posterRow, stillRow } from "../shelf/cards";
import type { RowPreset } from "../shelf/cards";
import { shelfCardKey, shelfRowKey } from "../shelf/keys";
import { EntryLine } from "../shelf/notes";
import { RowStack } from "../shelf/rows";
import type { StackLayout, StackRow } from "../shelf/rows";
import { destinationKey, detailsKey, playKey, settingsKey } from "../stage/destinations";
import { useOpenTitle } from "../stage/navigate";
import { useArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { focusFirst } from "../ui/focus";
import { ChevronMark } from "../ui/glyphs";

const none: readonly Entry[] = [];

/** Leaving the launcher card returns to tonight's screening, or to Settings when there is none. */
const leaveLauncher = [playKey, settingsKey] as const;

const homeLayout: StackLayout = { gapRem: 3, anchorRem: 31, idle: "below", slideMs: 700 };

/** Where the rows fade in under the stage: just above the active row's resting place. */
const horizonRem = homeLayout.anchorRem - 0.75;

/** Where the stage's block rests over its rows: its last line just above the active row. */
const liftedRem = homeLayout.anchorRem + 4.25 + 12.5;

interface HomeRow {
  readonly id: string;
  readonly name: string;
  readonly entries: readonly Entry[];
  readonly preset: RowPreset;
}

/** Each row, left out when it is empty, opened on the card a return lands on. */
const rowsOf = (
  continuing: readonly Entry[],
  recent: readonly Entry[],
  shows: readonly Entry[],
  films: readonly Entry[],
  returnKey: string | undefined
): readonly StackRow[] => {
  const rows: readonly HomeRow[] = [
    { id: "home-resume", name: "Continue Watching", entries: continuing, preset: stillRow },
    { id: "home-recent", name: "Recently Added", entries: recent, preset: posterRow },
    { id: "home-shows", name: "Shows", entries: shows, preset: posterRow },
    { id: "home-films", name: "Movies", entries: films, preset: posterRow },
  ];

  return rows.flatMap((row) => {
    if (row.entries.length === 0) {
      return [];
    }

    const returning = row.entries.findIndex(
      (entry) => shelfCardKey(row.id, entry.id) === returnKey
    );

    return [{ ...row, startIndex: Math.max(0, returning) }];
  });
};

const heroBarKey = "a-hero-bar";
const heroFilmPrefix = "a-hero-";

const heroFilmKey = (index: number): string => `${heroFilmPrefix}${index}`;

/** Typed as a string by norigin, but null while nothing has focus. */
type FocusKey = string | null;

const isHeroFilmKey = (key: FocusKey): key is string =>
  key?.startsWith(heroFilmPrefix) === true && key !== heroBarKey;

/** Where focus is on Home, as the d-pad guard reads it. */
interface HomePlace {
  readonly holding: boolean;
  /** The segment of the film on stage; null with one film, which has no bar. */
  readonly bar: string | null;
  readonly filmCount: number;
  /** The first row's own key, or null with no rows. */
  readonly firstRow: string | null;
  readonly firstRowCards: ReadonlySet<string>;
}

/** What a press reaches: the keys to try in turn, `stay`, or null to leave it to the spatial search. */
type HomeMove = readonly string[] | "stay" | null;

const downToRows = ({ firstRow }: HomePlace): HomeMove => (firstRow === null ? null : [firstRow]);

/** Play and Details are the stage's whole line, read top to bottom: the actions, the bar, the rows. */
const actionMove = (direction: Direction, key: string, place: HomePlace): HomeMove => {
  // Up reaches what stands above them: the search mark over Play, Shows over Details.
  if (direction === "up") {
    return [destinationKey(key === playKey ? "search" : "shows")];
  }

  if (direction === "down") {
    return place.bar === null ? downToRows(place) : [place.bar];
  }

  // Sideways past them is nowhere, never the top line.
  const outward = key === playKey ? "left" : "right";

  return direction === outward ? "stay" : null;
};

/** The bar ends at its first and last film; it never runs on into the crane or the cog. */
const segmentMove = (direction: Direction, at: number, place: HomePlace): HomeMove => {
  if (direction === "up") {
    return [playKey];
  }

  if (direction === "down") {
    return downToRows(place);
  }

  const end = direction === "left" ? 0 : place.filmCount - 1;

  return at === end ? "stay" : null;
};

const homeMove = (direction: Direction, key: FocusKey, place: HomePlace): HomeMove => {
  if (key === null) {
    return null;
  }

  if (key === playKey || key === detailsKey) {
    return actionMove(direction, key, place);
  }

  // The crane and the cog sit over the rows' first and last cards, but down from the top line
  // reaches the stage's Play while it shows.
  if (key === destinationKey("home") || key === settingsKey) {
    return direction === "down" && place.holding ? [playKey] : null;
  }

  if (isHeroFilmKey(key)) {
    return segmentMove(direction, Number(key.slice(heroFilmPrefix.length)), place);
  }

  if (direction !== "up" || !place.firstRowCards.has(key)) {
    return null;
  }

  return place.bar === null ? [playKey] : [place.bar, playKey];
};

/** Takes the moves the spatial search would get wrong on Home. */
const useHomeGuard = (place: HomePlace): void => {
  useNavigationGuard((direction) => {
    const key: FocusKey = getCurrentFocusKey();
    const move = homeMove(direction, key, place);

    if (move === null) {
      return false;
    }

    return move === "stay" || focusFirst(...move);
  });
};

interface Hold {
  readonly current: number;
  readonly since: number;
  readonly auto: boolean;
  readonly focusable: boolean;
  readonly onChoose: (index: number) => void;
}

const fillOf = (index: number, { current, auto }: Hold): string => {
  if (index < current || (index === current && !auto)) {
    return "scale-x-100";
  }

  return index === current ? "animate-hold" : "scale-x-0";
};

/**
 * One featured film's segment. Before the film on stage it is full, on it it fills over the hold, and
 * after it the track is empty. Focus thickens it and turns it Paper.
 */
const HeroSegment = ({
  film,
  index,
  hold,
}: {
  readonly film: Entry;
  readonly index: number;
  readonly hold: Hold;
}) => {
  const { current, since, auto, focusable, onChoose } = hold;

  const { ref } = useFocusable<object, HTMLButtonElement>({
    focusKey: heroFilmKey(index),
    focusable,
    onFocus: () => {
      onChoose(index);
    },
  });

  return (
    <button
      ref={ref}
      type="button"
      data-af="segment"
      aria-label={film.title}
      aria-current={index === current ? "true" : undefined}
      tabIndex={focusable ? undefined : -1}
      onClick={() => {
        onChoose(index);
        focusFirst(playKey);
      }}
      className="group flex h-6 min-w-0 flex-1 items-center"
    >
      <span className="bg-paper/20 group-data-[af-lit]:bg-paper/35 block h-[0.1875rem] w-full overflow-hidden rounded-full transition-[height] duration-200 ease-out group-data-[af-lit]:h-[0.5rem]">
        <span
          // A new hold restarts the fill, so it is keyed by when the hold began.
          key={index === current ? since : "still"}
          className={`bg-paper-dim group-data-[af-lit]:bg-paper block h-full origin-left ${fillOf(index, hold)}`}
          style={index === current && auto ? { animationDuration: `${heroHoldMs}ms` } : undefined}
        />
      </span>
    </button>
  );
};

/** The featured films as a row of segments under the actions: the hold, and the d-pad's way to the others. */
const HeroBar = ({ films, hold }: { readonly films: readonly Entry[]; readonly hold: Hold }) => {
  const { ref, focusKey } = useFocusable<object, HTMLDivElement>({
    focusKey: heroBarKey,
    focusable: hold.focusable,
    trackChildren: true,
    // Entering the bar always lands on the film on stage, not on the segment last visited.
    saveLastFocusedChild: false,
    preferredChildFocusKey: heroFilmKey(hold.current),
  });

  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref} className="absolute inset-x-0 top-full mt-4 flex gap-[0.375rem]">
        {films.map((film, index) => (
          <HeroSegment key={film.id} film={film} index={index} hold={hold} />
        ))}
      </div>
    </FocusContext.Provider>
  );
};

/**
 * The block over the backdrop. Holding, it is the film on stage, centred low with Play and Details;
 * over the rows it lifts and names the focused card, with its overview.
 */
const StageBlock = ({
  shown,
  featured,
  heroFilms,
  hold,
  server,
  onFocusStage,
  onPlay,
  onDetails,
}: {
  readonly shown: Entry;
  readonly featured: Entry;
  readonly heroFilms: readonly Entry[];
  readonly hold: Hold;
  readonly server: ServerUrl;
  readonly onFocusStage: () => void;
  readonly onPlay: () => void;
  readonly onDetails: () => void;
}) => {
  const holding = hold.focusable;

  return (
    <section
      aria-label={holding ? "Tonight's screening" : shown.title}
      className="left-safe-x ease-curtain absolute z-10 flex transition-transform duration-700"
      style={{
        bottom: "12.5rem",
        transform: holding ? "translateY(4.5rem)" : `translateY(calc(${liftedRem}rem - 100vh))`,
      }}
    >
      <div
        className={`flex w-[calc(100vw-2*var(--spacing-safe-x))] flex-col gap-7 ${
          holding ? "items-center text-center" : "items-start text-left"
        }`}
      >
        <TitleMark entry={shown} server={server} size={holding ? "hero" : "compact"} />
        <EntryLine entry={shown} centred={holding}>
          {holding || shown.overview === null ? null : (
            <p className="text-body text-paper-dim m-0 line-clamp-2 max-w-[60ch]">
              {shown.overview}
            </p>
          )}
        </EntryLine>
        <div
          className={`relative flex items-center gap-6 transition-opacity ${
            holding ? "ease-curtain opacity-100 duration-[420ms]" : "opacity-0 duration-100"
          }`}
        >
          <StagePlayAction
            focusKey={playKey}
            label={`Play ${featured.title}`}
            size="reduced"
            focusable={holding}
            onFocus={onFocusStage}
            onPress={onPlay}
          >
            Play
          </StagePlayAction>
          <StageQuietAction
            focusKey={detailsKey}
            label={`Details for ${featured.title}`}
            size="reduced"
            focusable={holding}
            onFocus={onFocusStage}
            onPress={onDetails}
          >
            Details
          </StageQuietAction>
          {heroFilms.length > 1 ? <HeroBar films={heroFilms} hold={hold} /> : null}
        </div>
      </div>
    </section>
  );
};

/** Home is the library: the featured film holds the stage, and the programme waits below. */
export const Home = () => {
  const ctx = useSignedIn();
  const { server } = ctx;
  const navigate = useNavigate();
  const openTitle = useOpenTitle();
  const returnKey = useArrival("home", playKey);

  // The launcher card holds focus while it shows, before Play and before any return: this runs
  // after the arrival's own focus.
  useEffect(() => {
    focusFirst(launcherAddKey);
  }, []);

  const { data: heroFilms } = useSuspenseQuery(featuredQuery(ctx));
  const continuing = useQuery(continueWatchingQuery(ctx)).data ?? none;
  const recent = useQuery(recentQuery(ctx)).data ?? none;
  const shows = useQuery(showsQuery(ctx)).data ?? none;
  const films = useQuery(filmsQuery(ctx)).data ?? none;

  const rows = useMemo(
    () => rowsOf(continuing, recent, shows, films, returnKey),
    [continuing, recent, shows, films, returnKey]
  );

  const heroIds = useMemo(() => heroFilms.map(({ id }) => id), [heroFilms]);

  const [lit, setLit] = useState<{ readonly entry: Entry; readonly row: number } | null>(null);
  const holding = lit === null;
  const cycle = useHeroCycle(heroIds, holding);
  // With no film pictured for the stage, the library's first film takes it alone.
  const featured = heroFilms[cycle.index] ?? films[0];
  const shown = lit?.entry ?? featured;
  const bar = heroFilms.length > 1 ? heroFilmKey(cycle.index) : null;

  const [firstRow] = rows;

  const firstRowCards = useMemo(
    () =>
      new Set(
        firstRow === undefined || !("entries" in firstRow)
          ? []
          : firstRow.entries.map((entry) => shelfCardKey(firstRow.id, entry.id))
      ),
    [firstRow]
  );

  useHomeGuard({
    holding,
    bar,
    filmCount: heroFilms.length,
    firstRow: firstRow === undefined ? null : shelfRowKey(firstRow.id),
    firstRowCards,
  });

  // When the next film takes the stage while the owner is on the bar, focus moves along with it.
  useEffect(() => {
    if (bar !== null && isHeroFilmKey(getCurrentFocusKey())) {
      focusFirst(bar);
    }
  }, [bar]);

  const onFocusEntry = useCallback(
    (entry: Entry, rowId: string) => {
      setLit({ entry, row: rows.findIndex((row) => row.id === rowId) });
    },
    [rows]
  );

  const onPressEntry = useCallback(
    (entry: Entry) => {
      openTitle(entry);
    },
    [openTitle]
  );

  if (shown === undefined || featured === undefined) {
    return null;
  }

  const hold: Hold = {
    current: cycle.index,
    since: cycle.since,
    auto: cycle.auto,
    focusable: holding,
    onChoose: (index) => {
      setLit(null);
      cycle.select(index);
    },
  };

  return (
    <main aria-label="Library" className="absolute inset-0">
      <Backdrop url={shown.backdrop === null ? null : backdropUrl(server, shown.backdrop)} />
      <InkField deep={!holding} />
      <StageBlock
        shown={shown}
        featured={featured}
        heroFilms={heroFilms}
        hold={hold}
        server={server}
        onFocusStage={() => {
          setLit(null);
        }}
        onPlay={() => {
          // A press in the instant the film changed was meant for the film that just left.
          if (!cycle.settled()) {
            return;
          }

          void navigate({
            to: "/screening/$id",
            params: { id: featured.id },
            search: { start: featured.positionTicks, after: "title" },
          });
        }}
        onDetails={() => {
          openTitle(featured);
        }}
      />
      <div
        aria-hidden="true"
        className={`text-paper-dim absolute bottom-[calc(var(--spacing-safe-y)/2)] left-1/2 -translate-x-1/2 transition-opacity duration-500 ${
          holding ? "opacity-100" : "opacity-0"
        }`}
      >
        <ChevronMark className="animate-drift block size-8" />
      </div>
      {/* The horizon stays put while the rows move under it. */}
      <div
        className="absolute inset-0"
        style={{
          maskImage: `linear-gradient(to bottom, transparent ${horizonRem - 3}rem, black ${horizonRem}rem)`,
        }}
      >
        <div className="pl-safe-x absolute inset-x-0 top-0">
          <RowStack
            rows={rows}
            active={lit?.row ?? -1}
            layout={homeLayout}
            server={server}
            onFocusEntry={onFocusEntry}
            onPressEntry={onPressEntry}
          />
        </div>
      </div>
      <LauncherCard leaveTo={leaveLauncher} />
    </main>
  );
};
