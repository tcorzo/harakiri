import { ItemId } from "@harakiri/jellyfin";
import type { ServerUrl } from "@harakiri/jellyfin";
import { useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { noop } from "es-toolkit";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { match } from "ts-pattern";

import { episodeCode } from "../data/entry";
import type { Entry } from "../data/entry";
import {
  seasonEpisodesQuery,
  seriesNextUpQuery,
  showSeasonsQuery,
  titleQuery,
} from "../data/queries";
import { useSignedIn } from "../data/session";
import { StagePlayAction } from "../shelf/actions";
import { episodeRow } from "../shelf/cards";
import { seriesLine } from "../shelf/helpers";
import { isShelfCardKey, shelfCardKey } from "../shelf/keys";
import { NotesLine } from "../shelf/notes";
import { CardTrack, HeadTab } from "../shelf/rows";
import { useCurrentDestination } from "../stage/current";
import { playKey } from "../stage/destinations";
import type { Destination } from "../stage/destinations";
import { useMoveGuard } from "../stage/moves";
import type { Move, MoveRule } from "../stage/moves";
import { useTitleArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { focusFirst } from "../ui/focus";
import { CheckCircleMark, ChevronMark } from "../ui/glyphs";
import { SheetLine, StageSheet } from "../ui/sheet";
import { playStandsAlone, TitleFrame } from "./title";

export const selectKey = "a-season-select";
export const seasonLineKey = (index: number): string => `a-season-line-${index}`;

/** The id of a season's row of episodes: its stills are `shelfCardKey(seasonRowId(season), id)`. */
export const seasonRowId = (season: Entry): string => `season-${season.id}`;

/** The season whose row holds the still `key` names, and that episode; null for any other key. */
const stillAt = (
  seasons: readonly Entry[],
  key: string | undefined
): { readonly season: Entry; readonly episode: ItemId } | null => {
  if (key === undefined || !isShelfCardKey(key)) {
    return null;
  }

  const [, row, id] = key.split("|");
  const season = seasons.find((candidate) => seasonRowId(candidate) === row);
  const episode = ItemId.safeParse(id);

  // Built back into a key, it must be the key it came from: anything else is not a still here.
  return season !== undefined &&
    episode.success &&
    shelfCardKey(seasonRowId(season), episode.data) === key
    ? { season, episode: episode.data }
    : null;
};

/** The season that files `episode`, matched by number as the server files it, so a special stays in Specials. */
const seasonOf = (seasons: readonly Entry[], episode: Entry): Entry | undefined =>
  seasons.find((season) => season.series?.season === episode.series?.season);

/**
 * The still of the episode a series page was asked to open on: undefined when the lookup failed,
 * or found something that is not one of this series' episodes, so the page opens on Next up.
 */
const askedStill = (
  seasons: readonly Entry[],
  seriesId: ItemId,
  asked: Entry | null | undefined
): string | undefined => {
  if (asked === null || asked === undefined || asked.kind !== "Episode") {
    return undefined;
  }

  const season = asked.series?.id === seriesId ? seasonOf(seasons, asked) : undefined;

  return season === undefined ? undefined : shelfCardKey(seasonRowId(season), asked.id);
};

/** Where a series page arrives, and the season it opens on. */
export interface SeriesArrival {
  /** The key it arrives on: where it was left, else the still of the episode asked for. */
  readonly key: string | undefined;
  /**
   * The season whose row holds that still, else Next up's, else the first, which is season 1 in
   * watching order; undefined for a series with no seasons.
   */
  readonly season: Entry | undefined;
}

/**
 * The one place that decides where a series page opens, so the loader that brings its season's
 * episodes and the page that shows them cannot disagree. `left` is the key the page was left on,
 * `asked` the episode it was asked to open on, when it was and the lookup found it.
 */
export const seriesArrival = ({
  seriesId,
  seasons,
  next,
  left,
  asked,
}: {
  readonly seriesId: ItemId;
  readonly seasons: readonly Entry[];
  readonly next: Entry | null;
  readonly left: string | undefined;
  readonly asked: Entry | undefined;
}): SeriesArrival => {
  const key = left ?? askedStill(seasons, seriesId, asked);

  return {
    key,
    season:
      stillAt(seasons, key)?.season ??
      (next === null ? undefined : seasonOf(seasons, next)) ??
      seasons[0],
  };
};

/** Next up when this season holds it, else the first episode not yet seen, or the first. */
const leadOf = (episodes: readonly Entry[], next: Entry | null = null): Entry | undefined =>
  episodes.find((episode) => episode.id === next?.id) ??
  episodes.find((episode) => !episode.played) ??
  episodes[0];

/** Where a press lands on a series page: the destination it opened over, and the still Down from the select reaches. */
export interface SeriesPlace {
  readonly from: Destination;
  /** The season's lead still: Next up when the season holds it, else its first unseen episode. */
  readonly lead: string | null;
}

/**
 * The page reads top to bottom: Play, the season select, the season's episodes. Play and the
 * select each stand alone on their line, and Up from any still returns to the select.
 */
export const seriesMove: MoveRule<SeriesPlace> = (direction, key, { from, lead }) => {
  if (key === playKey) {
    return direction === "down" ? [selectKey] : playStandsAlone(direction, key, from);
  }

  if (key === selectKey) {
    return match(direction)
      .returnType<Move>()
      .with("up", () => [playKey])
      .with("down", () => (lead === null ? null : [lead]))
      .with("left", "right", () => "stay")
      .exhaustive();
  }

  return direction === "up" && isShelfCardKey(key) ? [selectKey] : null;
};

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

/** The stage's side sheet of seasons. Back closes it and leaves the season as it was. */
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
  useEffect(() => {
    focusFirst(seasonLineKey(chosen), seasonLineKey(0));
  }, [chosen]);

  return (
    <StageSheet title="Seasons" focusKey="a-season-sheet" onClose={onClose}>
      {seasons.map((season, index) => {
        const showing = index === chosen;

        return (
          <SheetLine
            key={season.id}
            focusKey={seasonLineKey(index)}
            label={`${season.title}${seenWords(season)}${showing ? ", showing" : ""}`}
            current={showing}
            then={() => {
              onChoose(index);
            }}
            onFocus={() => {
              onFocusSeason(season);
            }}
          >
            <span
              // The season showing keeps the season line's red underline; it is a mark, never the focus.
              className={`border-b-2 text-[1.875rem]/[1.15] font-[540] tracking-[0.015em] ${
                showing ? "border-band" : "border-transparent"
              }`}
            >
              {season.title}
            </span>
            {/* A season seen through carries the seen mark; the counts are spoken, not printed. */}
            {season.played ? <CheckCircleMark className="ml-auto shrink-0" /> : null}
          </SheetLine>
        );
      })}
    </StageSheet>
  );
};

/** The series' name, its one line, its overview, and Play under them when there is one. */
const SeriesHead = ({
  series,
  server,
  children = null,
}: {
  readonly series: Entry;
  readonly server: ServerUrl;
  readonly children?: ReactNode;
}) => (
  <div className="flex flex-col gap-6">
    <div className="flex flex-col gap-3">
      <TitleMark entry={series} server={server} size="compact" />
      <NotesLine facts={seriesLine(series)} />
    </div>
    {series.overview === null ? null : (
      <p className="text-body text-paper-dim m-0 line-clamp-2 max-w-[56ch]">{series.overview}</p>
    )}
    {children}
  </div>
);

/**
 * A series' page: Play on the episode to watch next, the season select and the season's episodes.
 * It arrives on what it was left on (Play, or a still in its season); else on `episode`, the
 * episode it was asked to open on, a deep link read once; else on Play. The route's loader brings
 * the seasons, Next up, that episode and the opening season's episodes, so nothing here waits.
 */
export const SeriesStage = ({
  id,
  episode,
}: {
  readonly id: ItemId;
  readonly episode: ItemId | undefined;
}) => {
  const ctx = useSignedIn();

  const {
    data: { entry: series },
  } = useSuspenseQuery(titleQuery(ctx, id));

  const { data: seasons } = useSuspenseQuery(showSeasonsQuery(ctx, id));
  const { data: next } = useSuspenseQuery(seriesNextUpQuery(ctx, id));

  // The loader has read it already; a lookup that failed stays failed, and the page opens on Next up.
  const { data: asked } = useQuery({
    ...titleQuery(ctx, episode ?? id),
    enabled: episode !== undefined,
    retry: false,
    retryOnMount: false,
  });

  const arriving = {
    seriesId: id,
    seasons,
    next,
    asked: episode === undefined ? undefined : asked?.entry,
  };

  // A seen-through show draws Play once its first season is read; the select stands in until then.
  const left = useTitleArrival(
    id,
    seriesArrival({ ...arriving, left: undefined }).key ?? playKey,
    () => {
      focusFirst(playKey, selectKey);
    }
  );

  const { key: arrival, season: opening } = seriesArrival({ ...arriving, left });

  return opening === undefined ? (
    <TitleFrame entry={series} server={ctx.server}>
      <SeriesHead series={series} server={ctx.server} />
    </TitleFrame>
  ) : (
    <SeriesBody
      series={series}
      seasons={seasons}
      opening={opening}
      next={next}
      arrival={stillAt(seasons, arrival)?.episode ?? null}
    />
  );
};

/** The page of a series that has seasons: everything but the head is about choosing an episode. */
const SeriesBody = ({
  series,
  seasons,
  opening,
  next,
  arrival,
}: {
  readonly series: Entry;
  readonly seasons: readonly Entry[];
  readonly opening: Entry;
  readonly next: Entry | null;
  /** The episode whose still the page arrives on, or null when it arrives on Play. */
  readonly arrival: ItemId | null;
}) => {
  const ctx = useSignedIn();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const from = useCurrentDestination();

  const [current, setCurrent] = useState(opening);
  const [choosing, setChoosing] = useState(false);
  const [, startTransition] = useTransition();

  // Where focus lands once the sheet has closed and the chosen season's row has mounted.
  const land = useRef<"select" | "lead" | null>(null);

  // A chosen season loads in a transition while the sheet still shows, so the page never drops
  // to the house.
  const { data: episodes } = useSuspenseQuery(seasonEpisodesQuery(ctx, series.id, current));
  const row = seasonRowId(current);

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

  // Back from the screening lands where it started: the layout records the focused still or Play.
  const start = useCallback(
    (entry: Entry) => {
      void navigate({
        to: "/screening/$id",
        params: { id: entry.id },
        search: { start: entry.positionTicks },
      });
    },
    [navigate]
  );

  const down = leadOf(episodes, next);

  useMoveGuard(seriesMove, {
    from,
    lead: down === undefined ? null : shelfCardKey(row, down.id),
  });

  const code = play === null ? null : episodeCode(play);
  const verb = play === null || play.progress === null ? "Play" : "Resume";
  const shown = episodes.find((e) => e.id === arrival) ?? down;

  return (
    <TitleFrame entry={series} server={ctx.server}>
      <SeriesHead series={series} server={ctx.server}>
        {play === null ? null : (
          <div className="flex pt-2">
            <StagePlayAction
              focusKey={playKey}
              label={code === null ? `${verb} ${play.title}` : `${verb} ${code}, ${play.title}`}
              onPress={() => {
                start(play);
              }}
            >
              {verb}
              {code === null ? null : (
                <span className="ml-[0.6em] font-[480] opacity-85">{code}</span>
              )}
            </StagePlayAction>
          </div>
        )}
      </SeriesHead>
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
            episodes.findIndex((e) => e.id === shown?.id)
          )}
          server={ctx.server}
          onFocusEntry={noop}
          onPressEntry={start}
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
    </TitleFrame>
  );
};
