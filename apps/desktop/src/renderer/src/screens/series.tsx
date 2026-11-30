import type { ItemId, ServerUrl } from "@harakiri/jellyfin";
import {
  FocusContext,
  getCurrentFocusKey,
  useFocusable,
} from "@noriginmedia/norigin-spatial-navigation";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { noop } from "es-toolkit";
import { useCallback, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import type { ReactNode } from "react";

import type { Entry } from "../data/entry";
import {
  seasonEpisodesQuery,
  seriesNextUpQuery,
  showSeasonsQuery,
  titleQuery,
} from "../data/queries";
import { useSignedIn } from "../data/session";
import { useActionHandler, useNavigationGuard } from "../input/handlers";
import { StagePlayAction } from "../shelf/actions";
import { episodeRow } from "../shelf/cards";
import { seriesLine, shortCode } from "../shelf/helpers";
import { isShelfCardKey, shelfCardKey } from "../shelf/keys";
import { NotesLine } from "../shelf/notes";
import { CardTrack, HeadTab, ShelfHead } from "../shelf/rows";
import { useCurrentDestination } from "../stage/current";
import { destinationKey, playKey, titleRoute } from "../stage/destinations";
import { focusWhenMounted } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { focusFirst } from "../ui/focus";
import { CheckCircleMark, ChevronMark } from "../ui/glyphs";

const selectKey = "a-season-select";
const seasonLineKey = (index: number): string => `a-season-line-${index}`;
const episodesRow = (season: Entry): string => `season-${season.id}`;

/**
 * The season a series page opens on: the one that holds `episode` (the episode asked for, else
 * Next up), matched by number as the server files it, so a special stays in Specials; else the
 * first, which is season 1 in watching order.
 */
export const openingSeason = (
  seasons: readonly Entry[],
  episode: Entry | null
): Entry | undefined =>
  (episode === null
    ? undefined
    : seasons.find((season) => season.series?.season === episode.series?.season)) ?? seasons[0];

/** Next up when this season holds it, else the first episode not yet seen, or the first. */
const leadOf = (episodes: readonly Entry[], next: Entry | null = null): Entry | undefined =>
  episodes.find((episode) => episode.id === next?.id) ??
  episodes.find((episode) => !episode.played) ??
  episodes[0];

/** The section head's name is the select: the season showing, and a caret that says it opens. */
const SeasonSelect = ({
  name,
  open,
  onOpen,
}: {
  readonly name: string;
  readonly open: boolean;
  readonly onOpen: () => void;
}) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey: selectKey });

  return (
    // The tab stands clear of the control, so focus never takes the red with it.
    <h2 className="stage-head text-paper m-0 flex h-[3rem] shrink-0 items-center gap-3">
      <HeadTab />
      <button
        ref={ref}
        type="button"
        data-af="word"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${name}, choose a season`}
        onClick={onOpen}
        className="text-paper flex h-[3rem] items-center gap-4 px-3"
      >
        {name}
        <ChevronMark className="size-[0.9em]" />
      </button>
    </h2>
  );
};

/** What the sheet speaks for a season: seen through, or how many are left. */
const seenWords = (season: Entry): string => {
  if (season.played) {
    return ", seen";
  }

  return season.unplayedCount === null || season.unplayedCount === 0
    ? ""
    : `, ${season.unplayedCount} unseen`;
};

const SeasonLine = ({
  season,
  index,
  chosen,
  onChoose,
  onFocusSeason,
}: {
  readonly season: Entry;
  readonly index: number;
  readonly chosen: boolean;
  readonly onChoose: (index: number) => void;
  readonly onFocusSeason: (season: Entry) => void;
}) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({
    focusKey: seasonLineKey(index),
    onFocus: ({ node }) => {
      node.scrollIntoView({ block: "nearest" });
      onFocusSeason(season);
    },
  });

  return (
    <button
      ref={ref}
      type="button"
      data-af="line"
      aria-current={chosen ? "true" : undefined}
      aria-label={`${season.title}${seenWords(season)}${chosen ? ", showing" : ""}`}
      onClick={() => {
        onChoose(index);
      }}
      // A finer line than the list's 4.5rem, so twelve seasons and Specials stand in one sheet.
      className={`flex min-h-[3.75rem] w-full shrink-0 items-center gap-6 px-4 text-left ${
        chosen ? "text-paper" : "text-paper-dim"
      }`}
    >
      <span
        // The season showing keeps the season line's red underline; it is a mark, never the focus.
        className={`stretch-wide border-b-2 text-[1.875rem]/[1.15] font-[540] tracking-[0.015em] ${
          chosen ? "border-band" : "border-transparent"
        }`}
      >
        {season.title}
      </span>
      {/* A season seen through carries the seen mark; the counts are spoken, not printed. */}
      {season.played ? <CheckCircleMark className="ml-auto shrink-0" /> : null}
    </button>
  );
};

/**
 * a2's side sheet of seasons, not `ui/sheet`'s: that one dims the house, stands wider, heads
 * itself with the boxed section head and takes only list actions as rows. Back closes it and
 * leaves the season as it was.
 */
const SeasonSheet = ({
  seasons,
  chosen,
  onChoose,
  onClose,
  onFocusSeason,
}: {
  readonly seasons: readonly Entry[];
  readonly chosen: number;
  readonly onChoose: (index: number) => void;
  readonly onClose: () => void;
  readonly onFocusSeason: (season: Entry) => void;
}) => {
  const { ref, focusKey } = useFocusable<object, HTMLElement>({
    focusKey: "a-season-sheet",
    isFocusBoundary: true,
  });

  // Over the stage's own Back, which would leave the page.
  useActionHandler("back", onClose, "overlay");

  useEffect(() => {
    focusFirst(seasonLineKey(chosen), seasonLineKey(0));
  }, [chosen]);

  return (
    <FocusContext.Provider value={focusKey}>
      <section
        ref={ref}
        aria-label="Seasons"
        className="bg-ink-raised pr-safe-x py-safe-y absolute inset-y-0 right-0 z-20 flex w-[40rem] flex-col gap-6 pl-12 shadow-[-1.5rem_0_4rem_var(--color-shade)]"
      >
        <ShelfHead>Seasons</ShelfHead>
        <div data-dock="seasons" className="-mx-3 flex min-h-0 flex-col overflow-hidden px-3 py-2">
          {seasons.map((season, index) => (
            <SeasonLine
              key={season.id}
              season={season}
              index={index}
              chosen={index === chosen}
              onChoose={onChoose}
              onFocusSeason={onFocusSeason}
            />
          ))}
        </div>
      </section>
    </FocusContext.Provider>
  );
};

/** The series' name, its one line, its overview and Play over its backdrop; the episodes follow. */
const SeriesFrame = ({
  series,
  server,
  play = null,
  children = null,
}: {
  readonly series: Entry;
  readonly server: ServerUrl;
  readonly play?: ReactNode;
  readonly children?: ReactNode;
}) => (
  <div aria-label={series.title} className="absolute inset-0">
    <Backdrop url={series.backdrop === null ? null : backdropUrl(server, series.backdrop)} />
    <InkField deep />
    <div className="px-safe-x pb-safe-y absolute inset-0 flex flex-col justify-end gap-10 pt-[calc(var(--spacing-safe-y)+5.5rem)]">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <TitleMark entry={series} server={server} size="compact" />
          <NotesLine facts={seriesLine(series)} />
        </div>
        <p className="text-body text-paper-dim m-0 line-clamp-2 max-w-[56ch]">{series.overview}</p>
        {play}
      </div>
      {children}
    </div>
  </div>
);

/**
 * A series' page: Play on the episode to watch next, the season select and the season's episodes.
 * `episode` is the episode it opens on, focused. The route's loader brings the seasons, Next up,
 * that episode and the opening season's episodes, so nothing here waits on arrival.
 */
export const SeriesStage = ({
  id,
  episode,
}: {
  readonly id: ItemId;
  readonly episode: ItemId | undefined;
}) => {
  const ctx = useSignedIn();

  // The episode asked for on arrival. Starting a screening rewrites `episode` so Back lands on
  // it; the page already shows it by then, so it is not read again.
  // oxlint-disable-next-line react/hook-use-state -- read once as the page mounts, never set
  const [arrival] = useState(episode);

  const {
    data: { entry: series },
  } = useSuspenseQuery(titleQuery(ctx, id));

  const { data: seasons } = useSuspenseQuery(showSeasonsQuery(ctx, id));
  const { data: next } = useSuspenseQuery(seriesNextUpQuery(ctx, id));

  // With no episode asked for this reads the series again, which is already here.
  const {
    data: { entry: asked },
  } = useSuspenseQuery(titleQuery(ctx, arrival ?? id));

  const target = arrival === undefined ? null : asked;
  const opening = openingSeason(seasons, target ?? next);

  return opening === undefined ? (
    <SeriesFrame series={series} server={ctx.server} />
  ) : (
    <Seasons
      series={series}
      seasons={seasons}
      opening={opening}
      next={next}
      target={target}
      episode={episode}
    />
  );
};

/** The page of a series that has seasons: everything but the frame is about choosing an episode. */
const Seasons = ({
  series,
  seasons,
  opening,
  next,
  target,
  episode,
}: {
  readonly series: Entry;
  readonly seasons: readonly Entry[];
  readonly opening: Entry;
  readonly next: Entry | null;
  /** The episode the page opened on, or null. */
  readonly target: Entry | null;
  /** The route's `episode`, as it is now. */
  readonly episode: ItemId | undefined;
}) => {
  const ctx = useSignedIn();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const navigateHere = titleRoute.useNavigate();
  const from = useCurrentDestination();

  const [current, setCurrent] = useState(opening);
  const [choosing, setChoosing] = useState(false);
  const [, startTransition] = useTransition();

  // Where focus lands once the sheet has closed and the chosen season's row has mounted.
  const land = useRef<"select" | "lead" | null>(null);

  // A chosen season loads in a transition while the sheet still shows, so the page never drops
  // to the house.
  const { data: episodes } = useSuspenseQuery(seasonEpisodesQuery(ctx, series.id, current));
  const row = episodesRow(current);

  // Seen through, Play starts the show again: the first numbered season's first episode.
  const first = seasons.find((season) => season.series?.season !== 0) ?? current;

  const { data: firstEpisodes } = useQuery({
    ...seasonEpisodesQuery(ctx, series.id, first),
    enabled: next === null,
  });

  const play = next ?? firstEpisodes?.[0] ?? null;

  const openSeasons = useCallback(() => {
    setChoosing(true);
  }, []);

  const closeSeasons = useCallback(() => {
    land.current = "select";
    setChoosing(false);
  }, []);

  const choose = useCallback(
    (index: number) => {
      const season = seasons[index];

      if (season === undefined) {
        return;
      }

      land.current = "lead";
      startTransition(() => {
        setCurrent(season);
        setChoosing(false);
      });
    },
    [seasons]
  );

  // Asks for a season's episodes as its line takes focus, so choosing it shows them at once.
  const preloadSeason = useCallback(
    (season: Entry) => {
      void queryClient.query(seasonEpisodesQuery(ctx, series.id, season)).catch(noop);
    },
    [queryClient, ctx, series.id]
  );

  useEffect(() => {
    if (choosing || land.current === null) {
      return;
    }

    const lead = land.current === "lead" ? leadOf(episodes) : undefined;
    focusFirst(...(lead === undefined ? [] : [shelfCardKey(row, lead.id)]), selectKey);
    land.current = null;
  }, [choosing, episodes, row]);

  const shown = target !== null && episodes.some((e) => e.id === target.id) ? target : null;

  // Arrival: the episode the page was opened on, else Play, which a seen-through show draws once
  // its first season is read.
  const arrive = useEffectEvent(() =>
    focusWhenMounted(shown === null ? [playKey] : [shelfCardKey(row, shown.id)], () => {
      focusFirst(playKey, selectKey);
    })
  );

  useEffect(() => arrive(), []);

  // Starts a screening. `at` is where Back from it lands: the episode's still, or Play.
  const start = useCallback(
    (entry: Entry, at: ItemId | undefined) => {
      if (at !== episode) {
        void navigateHere({ search: (search) => ({ ...search, episode: at }), replace: true });
      }

      void navigate({
        to: "/screening/$id",
        params: { id: entry.id },
        search: { start: entry.positionTicks },
      });
    },
    [episode, navigate, navigateHere]
  );

  const pressEpisode = useCallback(
    (entry: Entry) => {
      start(entry, entry.id);
    },
    [start]
  );

  // The page reads top to bottom: Play, the season select, the season's episodes.
  useNavigationGuard((direction) => {
    const key = getCurrentFocusKey();

    if (choosing) {
      return false;
    }

    if (direction === "down" && key === playKey) {
      return focusFirst(selectKey);
    }

    if (direction === "down" && key === selectKey) {
      const lead = leadOf(episodes, next);

      return lead === undefined ? false : focusFirst(shelfCardKey(row, lead.id));
    }

    if (direction === "up" && isShelfCardKey(key)) {
      return focusFirst(selectKey);
    }

    if (direction === "up" && key === selectKey) {
      return focusFirst(playKey);
    }

    if (direction === "up" && key === playKey) {
      return focusFirst(destinationKey(from));
    }

    // Play and the select each stand alone on their line; they never run on into the top line.
    return (
      (key === selectKey || key === playKey) && (direction === "right" || direction === "left")
    );
  });

  const code = play === null ? null : shortCode(play);
  const verb = play?.progress === null ? "Play" : "Resume";
  const lead = shown ?? leadOf(episodes, next);

  return (
    <SeriesFrame
      series={series}
      server={ctx.server}
      play={
        play === null ? null : (
          <div className="flex pt-2">
            <StagePlayAction
              focusKey={playKey}
              label={`${verb} ${code ?? ""}, ${play.title}`}
              onPress={() => {
                start(play, undefined);
              }}
            >
              {verb}
              {code === null ? null : (
                <span className="stretch-condensed ml-[0.6em] font-[480] opacity-85">{code}</span>
              )}
            </StagePlayAction>
          </div>
        )
      }
    >
      <section aria-label="Episodes" className="flex flex-col gap-3">
        <header className="flex h-[3rem] items-center">
          <SeasonSelect name={current.title} open={choosing} onOpen={openSeasons} />
        </header>
        <CardTrack
          // A new season is a new row: it opens on its lead, with no slide from the last.
          key={current.id}
          rowId={row}
          entries={episodes}
          preset={episodeRow}
          startIndex={Math.max(
            0,
            episodes.findIndex((e) => e.id === lead?.id)
          )}
          server={ctx.server}
          onFocusEntry={noop}
          onPressEntry={pressEpisode}
        />
      </section>
      {choosing ? (
        <SeasonSheet
          seasons={seasons}
          chosen={seasons.findIndex((season) => season.id === current.id)}
          onChoose={choose}
          onClose={closeSeasons}
          onFocusSeason={preloadSeason}
        />
      ) : null}
    </SeriesFrame>
  );
};
