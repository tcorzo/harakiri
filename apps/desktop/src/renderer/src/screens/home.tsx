import type { Direction } from "@harakiri/input";
import type { ServerUrl } from "@harakiri/jellyfin";
import { FocusContext, useFocusable } from "@noriginmedia/norigin-spatial-navigation";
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
import { LauncherCard, launcherAddKey } from "../launcher/launcher-card";
import { StagePlayAction, StageQuietAction } from "../shelf/actions";
import { posterRow, stillRow } from "../shelf/cards";
import { shelfRowKey, shelfRowOfCard } from "../shelf/keys";
import { EntryLine } from "../shelf/notes";
import { hasCards, RowStack } from "../shelf/rows";
import type { StackLayout, StackRow } from "../shelf/rows";
import { destinationKey, detailsKey, playKey, settingsKey } from "../stage/destinations";
import { useMoveGuard } from "../stage/moves";
import type { Move, MoveRule } from "../stage/moves";
import { useOpenTitle } from "../stage/navigate";
import { useArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { currentFocusKey, focusFirst } from "../ui/focus";
import { ChevronMark } from "../ui/glyphs";
import { carouselHoldMs, useCarousel } from "./carousel";

const none: readonly Entry[] = [];

/** Leaving the launcher card returns to tonight's screening, or to Settings when there is none. */
const leaveLauncher = [playKey, settingsKey] as const;

export const homeLayout: StackLayout = { gapRem: 3, anchorRem: 31, idle: "below", slideMs: 700 };

/** Where the rows fade in under the stage: just above the active row's resting place. */
const horizonRem = homeLayout.anchorRem - 0.75;

/** Where the stage's block rests over its rows: its last line just above the active row. */
const liftedRem = homeLayout.anchorRem + 4.25 + 12.5;

/** Home's rows by the ids their cards' keys carry. */
export const homeRowIds = {
  resume: "home-resume",
  recent: "home-recent",
  shows: "home-shows",
  films: "home-films",
} as const;

/** Every row, in order; the stack leaves out the empty ones. */
const rowsOf = ({
  continuing,
  recent,
  shows,
  films,
}: {
  readonly continuing: readonly Entry[];
  readonly recent: readonly Entry[];
  readonly shows: readonly Entry[];
  readonly films: readonly Entry[];
}): readonly StackRow[] => [
  { id: homeRowIds.resume, name: "Continue Watching", entries: continuing, preset: stillRow },
  { id: homeRowIds.recent, name: "Recently Added", entries: recent, preset: posterRow },
  { id: homeRowIds.shows, name: "Shows", entries: shows, preset: posterRow },
  { id: homeRowIds.films, name: "Movies", entries: films, preset: posterRow },
];

// The keys keep the stage's first name for the carousel, "hero".
export const carouselBarKey = "a-hero-bar";
const carouselFilmPrefix = "a-hero-";

export const carouselFilmKey = (index: number): string => `${carouselFilmPrefix}${index}`;

const isCarouselFilmKey = (key: string | null): key is string =>
  key?.startsWith(carouselFilmPrefix) === true && key !== carouselBarKey;

/** Where focus is on Home, as the d-pad guard reads it. */
export interface HomePlace {
  /** Nothing in the rows is lit: the stage holds its film, or, with none, the rows wait below. */
  readonly holding: boolean;
  /** The segment of the film on stage; null with one film or none, which have no bar. */
  readonly bar: string | null;
  readonly filmCount: number;
  /** The id of the first row with cards, or null with none. */
  readonly firstRow: string | null;
}

const rowKeys = ({ firstRow }: HomePlace): string[] =>
  firstRow === null ? [] : [shelfRowKey(firstRow)];

const downToRows = (place: HomePlace): Move => {
  const keys = rowKeys(place);

  return keys.length === 0 ? null : keys;
};

/** Play and Details are the stage's whole line, read top to bottom: the actions, the bar, the rows. */
const actionMove = (direction: Direction, key: string, place: HomePlace): Move => {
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
const segmentMove = (direction: Direction, at: number, place: HomePlace): Move => {
  if (direction === "up") {
    return [playKey];
  }

  if (direction === "down") {
    return downToRows(place);
  }

  const end = direction === "left" ? 0 : place.filmCount - 1;

  return at === end ? "stay" : null;
};

/** The moves the spatial search would get wrong on Home. */
export const homeMove: MoveRule<HomePlace> = (direction, key, place) => {
  if (key === null) {
    return null;
  }

  if (key === playKey || key === detailsKey) {
    return actionMove(direction, key, place);
  }

  // The crane and the cog sit over the rows' first and last cards, but down from the top line
  // reaches the stage's Play while it shows, and the first row when no film holds the stage.
  if (key === destinationKey("home") || key === settingsKey) {
    return direction === "down" && place.holding ? [playKey, ...rowKeys(place)] : null;
  }

  if (isCarouselFilmKey(key)) {
    return segmentMove(direction, Number(key.slice(carouselFilmPrefix.length)), place);
  }

  if (direction !== "up" || place.firstRow === null || shelfRowOfCard(key) !== place.firstRow) {
    return null;
  }

  return place.bar === null ? [playKey] : [place.bar, playKey];
};

interface Hold {
  readonly current: number;
  readonly since: number;
  readonly auto: boolean;
  /** The stage holds its film: Play, Details and the bar take focus. */
  readonly holding: boolean;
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
const CarouselSegment = ({
  film,
  index,
  hold,
}: {
  readonly film: Entry;
  readonly index: number;
  readonly hold: Hold;
}) => {
  const { current, since, auto, holding, onChoose } = hold;

  const { ref } = useFocusable<object, HTMLButtonElement>({
    focusKey: carouselFilmKey(index),
    focusable: holding,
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
      tabIndex={holding ? undefined : -1}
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
          style={
            index === current && auto ? { animationDuration: `${carouselHoldMs}ms` } : undefined
          }
        />
      </span>
    </button>
  );
};

/** The featured films as a row of segments under the actions: the hold, and the d-pad's way to the others. */
const CarouselBar = ({
  films,
  hold,
}: {
  readonly films: readonly Entry[];
  readonly hold: Hold;
}) => {
  const { ref, focusKey } = useFocusable<object, HTMLDivElement>({
    focusKey: carouselBarKey,
    focusable: hold.holding,
    trackChildren: true,
    // Entering the bar always lands on the film on stage, not on the segment last visited.
    saveLastFocusedChild: false,
    preferredChildFocusKey: carouselFilmKey(hold.current),
  });

  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref} className="absolute inset-x-0 top-full mt-4 flex gap-[0.375rem]">
        {films.map((film, index) => (
          <CarouselSegment key={film.id} film={film} index={index} hold={hold} />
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
  carouselFilms,
  hold,
  server,
  onFocusStage,
  onPlay,
  onDetails,
}: {
  readonly shown: Entry;
  readonly featured: Entry;
  readonly carouselFilms: readonly Entry[];
  readonly hold: Hold;
  readonly server: ServerUrl;
  readonly onFocusStage: () => void;
  readonly onPlay: () => void;
  readonly onDetails: () => void;
}) => {
  const { holding } = hold;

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
        <TitleMark entry={shown} server={server} size={holding ? "carousel" : "compact"} />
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
          {carouselFilms.length > 1 ? <CarouselBar films={carouselFilms} hold={hold} /> : null}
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

  const { data: carouselFilms } = useSuspenseQuery(featuredQuery(ctx));
  const continuing = useQuery(continueWatchingQuery(ctx)).data ?? none;
  const recent = useQuery(recentQuery(ctx)).data ?? none;
  const shows = useQuery(showsQuery(ctx)).data ?? none;
  const films = useQuery(filmsQuery(ctx)).data ?? none;

  const rows = useMemo(
    () => rowsOf({ continuing, recent, shows, films }),
    [continuing, recent, shows, films]
  );

  const carouselIds = useMemo(() => carouselFilms.map(({ id }) => id), [carouselFilms]);

  const [lit, setLit] = useState<{ readonly entry: Entry; readonly row: string } | null>(null);
  const holding = lit === null;
  const cycle = useCarousel(carouselIds, holding);
  // With no film pictured for the stage, the library's first film takes it alone; with no film at
  // all, the rows hold the screen by themselves.
  const featured = carouselFilms[cycle.index] ?? films[0];
  const art = (lit?.entry ?? featured)?.backdrop ?? null;
  const bar = carouselFilms.length > 1 ? carouselFilmKey(cycle.index) : null;

  useMoveGuard(homeMove, {
    holding,
    bar,
    filmCount: carouselFilms.length,
    firstRow: rows.find(hasCards)?.id ?? null,
  });

  // When the next film takes the stage while the owner is on the bar, focus moves along with it.
  useEffect(() => {
    if (bar !== null && isCarouselFilmKey(currentFocusKey())) {
      focusFirst(bar);
    }
  }, [bar]);

  const onFocusEntry = useCallback((entry: Entry, row: string) => {
    setLit({ entry, row });
  }, []);

  const onPressEntry = useCallback(
    (entry: Entry) => {
      openTitle(entry);
    },
    [openTitle]
  );

  const hold: Hold = {
    current: cycle.index,
    since: cycle.since,
    auto: cycle.auto,
    holding,
    onChoose: (index) => {
      setLit(null);
      cycle.select(index);
    },
  };

  return (
    <main aria-label="Library" className="absolute inset-0">
      <Backdrop url={art === null ? null : backdropUrl(server, art)} />
      <InkField deep={!holding} />
      {featured === undefined ? null : (
        <StageBlock
          shown={lit?.entry ?? featured}
          featured={featured}
          carouselFilms={carouselFilms}
          hold={hold}
          server={server}
          onFocusStage={() => {
            setLit(null);
          }}
          // A press in the instant the film changed was meant for the film that just left.
          onPlay={() => {
            if (cycle.settled()) {
              void navigate({
                to: "/screening/$id",
                params: { id: featured.id },
                search: { start: featured.positionTicks, titleOver: "home" },
              });
            }
          }}
          onDetails={() => {
            if (cycle.settled()) {
              openTitle(featured);
            }
          }}
        />
      )}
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
            activeRow={lit?.row ?? null}
            openAt={returnKey}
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
