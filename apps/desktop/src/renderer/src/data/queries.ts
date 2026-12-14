import {
  continueWatchingQuery as continueWatching,
  creditsQuery as credits,
  episodesQuery as episodes,
  filmsQuery as films,
  heroQuery,
  itemQuery as item,
  latestQuery,
  libraryRootKey,
  nextUpQuery,
  resumeQuery,
  searchQuery as search,
  seasonEpisodesQuery as seasonEpisodes,
  seasonsQuery as seasons,
  sectionsQuery,
  seriesNextUpQuery as seriesNextUp,
  showQuery as show,
  showsQuery as shows,
} from "@harakiri/jellyfin";
import type { ItemId, PersonHit, ProgrammeSection } from "@harakiri/jellyfin";
import { getEpisodes } from "@harakiri/jellyfin/generated";
import type { BaseItemDto } from "@harakiri/jellyfin/generated";
import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { toEntry } from "./entry";
import type { Entry } from "./entry";
import type { SignedIn } from "./session";

const entries = (items: readonly BaseItemDto[]): Entry[] => items.map(toEntry);

export interface Section {
  readonly id: string;
  readonly title: string;
  readonly entries: readonly Entry[];
}

const sections = (list: readonly ProgrammeSection[]): Section[] =>
  list.map((s) => ({ id: s.id, title: s.title, entries: entries(s.items) }));

export const featuredQuery = (ctx: SignedIn) =>
  queryOptions({ ...heroQuery(ctx), select: entries });

export const continueQuery = (ctx: SignedIn) =>
  queryOptions({ ...resumeQuery(ctx), select: entries });

export const upNextQuery = (ctx: SignedIn) =>
  queryOptions({ ...nextUpQuery(ctx), select: entries });

export const recentQuery = (ctx: SignedIn) =>
  queryOptions({ ...latestQuery(ctx), select: entries });

export const programmeQuery = (ctx: SignedIn) =>
  queryOptions({ ...sectionsQuery(ctx), select: sections });

const title = (raw: BaseItemDto) => ({ entry: toEntry(raw), item: raw });

export const titleQuery = (ctx: SignedIn, id: ItemId) =>
  queryOptions({ ...item(ctx, id), select: title });

export const seasonsQuery = (ctx: SignedIn, seriesId: ItemId) =>
  queryOptions({ ...seasons(ctx, seriesId), select: entries });

export const episodesQuery = (ctx: SignedIn, seriesId: ItemId, seasonId: ItemId) =>
  queryOptions({ ...episodes(ctx, seriesId, seasonId), select: entries });

export const filmsQuery = (ctx: SignedIn) => queryOptions({ ...films(ctx), select: entries });

export const showsQuery = (ctx: SignedIn) => queryOptions({ ...shows(ctx), select: entries });

export const continueWatchingQuery = (ctx: SignedIn) =>
  queryOptions({ ...continueWatching(ctx), select: entries });

const showOf = (raw: {
  readonly series: BaseItemDto;
  readonly seasons: readonly BaseItemDto[];
}) => ({
  series: toEntry(raw.series),
  seasons: entries(raw.seasons),
});

export const showQuery = (ctx: SignedIn, seriesId: ItemId) =>
  queryOptions({ ...show(ctx, seriesId), select: showOf });

export const seasonEpisodesQuery = (
  ctx: SignedIn,
  seriesId: ItemId,
  season: { readonly id: ItemId; readonly number: number | null }
) => queryOptions({ ...seasonEpisodes(ctx, seriesId, season), select: entries });

const entryOrNull = (raw: BaseItemDto | null): Entry | null => (raw === null ? null : toEntry(raw));

export const seriesNextUpQuery = (ctx: SignedIn, seriesId: ItemId) =>
  queryOptions({ ...seriesNextUp(ctx, seriesId), select: entryOrNull });

export type Person = PersonHit;

export interface SearchResults {
  readonly shows: readonly Entry[];
  readonly films: readonly Entry[];
  readonly episodes: readonly Entry[];
  readonly people: readonly Person[];
}

const searchResults = (raw: {
  readonly shows: readonly BaseItemDto[];
  readonly films: readonly BaseItemDto[];
  readonly episodes: readonly BaseItemDto[];
  readonly people: readonly Person[];
}): SearchResults => ({
  shows: entries(raw.shows),
  films: entries(raw.films),
  episodes: entries(raw.episodes),
  people: raw.people,
});

export const searchQuery = (ctx: SignedIn, term: string) =>
  queryOptions({ ...search(ctx, term), select: searchResults });

const creditsOf = (raw: readonly BaseItemDto[]) => {
  const all = entries(raw);

  return {
    shows: all.filter((entry) => entry.kind === "Series"),
    films: all.filter((entry) => entry.kind === "Movie"),
  };
};

export const creditsQuery = (ctx: SignedIn, personId: ItemId) =>
  queryOptions({ ...credits(ctx, personId), select: creditsOf });

/** The raw item query, for prefetching and invalidation where no mapping is wanted. */
export const rawItemQuery = item;

/** The episode after `episodeId` in its series, across seasons; null after the last one. */
export const nextEpisodeQuery = (ctx: SignedIn, seriesId: ItemId, episodeId: ItemId) =>
  queryOptions({
    queryKey: [...libraryRootKey(ctx), "next-episode", episodeId],
    staleTime: 0,
    queryFn: async ({ signal }): Promise<Entry | null> => {
      const { data } = await getEpisodes({
        client: ctx.client,
        signal,
        throwOnError: true,
        path: { seriesId },
        query: {
          userId: ctx.userId,
          startItemId: episodeId,
          limit: 2,
          enableImageTypes: ["Primary", "Thumb", "Backdrop"],
          imageTypeLimit: 1,
        },
      });

      const next = data.Items?.[1];

      return next === undefined ? null : toEntry(next);
    },
  });

/**
 * What a finished screening changed on the server: the item's resume point and played mark, the
 * rows and grids built from them, and for an episode its series' counts. The hero and the genre
 * sections stay as they are, so the library the owner returns to has not reshuffled.
 */
export const playedKeys = (ctx: SignedIn, entry: Entry): readonly (readonly unknown[])[] => {
  const root = libraryRootKey(ctx);

  const keys: (readonly unknown[])[] = [
    item(ctx, entry.id).queryKey,
    [...root, "resume"],
    [...root, "next-up"],
    [...root, "next-episode"],
    [...root, "films"],
    [...root, "shows"],
  ];

  if (entry.series !== null) {
    keys.push(
      item(ctx, entry.series.id).queryKey,
      [...root, "seasons", entry.series.id],
      [...root, "episodes", entry.series.id]
    );
  }

  return keys;
};

/**
 * Refetches what a screening changed once the server has stored it, on the player's `reported`
 * event for the item, which follows the stop report. The screen that played it is usually gone by
 * then (it hands the title page back as soon as mpv quits), so this listens on its own and stops
 * after that one event.
 */
export const refetchWhenReported = (
  queryClient: QueryClient,
  ctx: SignedIn,
  entry: Entry
): void => {
  const keys = playedKeys(ctx, entry);

  const unsubscribe = window.harakiri.player.onEvent((event) => {
    if (event.itemId !== entry.id || event.phase !== "reported") {
      return;
    }

    unsubscribe();

    for (const queryKey of keys) {
      void queryClient.invalidateQueries({ queryKey });
    }
  });
};
