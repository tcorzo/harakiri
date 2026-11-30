import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import { classifyFidelity } from "./fidelity";
import { createClient } from "./generated/client";
import type { Client } from "./generated/client";
import {
  getEpisodes,
  getItem,
  getItems,
  getLatestMedia,
  getNextUp,
  getPersons,
  getPublicSystemInfo,
  getPublicUsers,
  getResumeItems,
  getSeasons,
} from "./generated/sdk.gen";
import type {
  BaseItemDto,
  ImageType,
  ItemFields,
  PublicSystemInfo,
  UserDto,
} from "./generated/types.gen";
import { ItemId } from "./ids";
import type { ServerUrl, UserId } from "./ids";

/** A signed-in client (see createJellyfinClient) and the user it acts for. */
export interface LibraryContext {
  readonly client: Client;
  readonly userId: UserId;
}

export interface ProgrammeSection {
  readonly id: string;
  readonly title: string;
  readonly items: readonly BaseItemDto[];
}

const HERO_POOL = 12;
const HERO_FILMS = 5;

const isHdr = (item: BaseItemDto): boolean =>
  (classifyFidelity(item.MediaSources?.[0])?.picture.range ?? "SDR") !== "SDR";

const ROW_LIMIT = 16;
const SECTION_COUNT = 6;
const SECTION_ITEMS = 20;

const POSTER: ImageType[] = ["Primary"];
const LANDSCAPE: ImageType[] = ["Primary", "Thumb", "Backdrop"];

// The stage's lists: every image a card, a carousel slide or a title page may draw, and the
// original title and sort name it shows and orders by.
const STAGE_IMAGES: ImageType[] = ["Primary", "Backdrop", "Logo", "Thumb"];
const STAGE_FIELDS: ItemFields[] = ["Overview", "OriginalTitle", "SortName"];
const listed = { enableImageTypes: STAGE_IMAGES, imageTypeLimit: 1, fields: STAGE_FIELDS };

/** Every library query key starts with this, so sign-out can drop them all at once. */
export const libraryRootKey = ({ client, userId }: LibraryContext) =>
  ["jellyfin", client.getConfig().baseUrl ?? "", userId] as const;

const key = <const T extends readonly unknown[]>(ctx: LibraryContext, ...rest: T) =>
  [...libraryRootKey(ctx), ...rest] as const;

// Random order is fixed for the life of the QueryClient: one programme per session.
export const heroQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "hero"),
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getItems({
        client: ctx.client,
        signal,
        throwOnError: true,
        query: {
          userId: ctx.userId,
          includeItemTypes: ["Movie"],
          recursive: true,
          imageTypes: ["Backdrop", "Logo"],
          enableImageTypes: ["Backdrop", "Logo"],
          imageTypeLimit: 1,
          fields: ["MediaSources"],
          sortBy: ["Random"],
          limit: HERO_POOL,
        },
      });

      const films = data.Items ?? [];

      return [...films.filter(isHdr), ...films.filter((item) => !isHdr(item))].slice(0, HERO_FILMS);
    },
  });

export const resumeQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "resume"),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getResumeItems({
        client: ctx.client,
        signal,
        throwOnError: true,
        query: {
          userId: ctx.userId,
          mediaTypes: ["Video"],
          enableImageTypes: LANDSCAPE,
          imageTypeLimit: 1,
          limit: ROW_LIMIT,
        },
      });

      return data.Items ?? [];
    },
  });

export const nextUpQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "next-up"),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getNextUp({
        client: ctx.client,
        signal,
        throwOnError: true,
        query: {
          userId: ctx.userId,
          enableImageTypes: LANDSCAPE,
          imageTypeLimit: 1,
          limit: ROW_LIMIT,
        },
      });

      return data.Items ?? [];
    },
  });

// Films and shows, not episodes: the server counts each episode against the limit
// before grouping them by series, so a batch of new episodes empties the row.
export const latestQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "latest"),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getLatestMedia({
        client: ctx.client,
        signal,
        throwOnError: true,
        query: {
          userId: ctx.userId,
          includeItemTypes: ["Movie", "Series"],
          limit: ROW_LIMIT,
          ...listed,
        },
      });

      return data;
    },
  });

// Grouped from one /Items page rather than /Genres: the server fills its genre
// index only at the end of a library scan, while items carry Genres at once.
export const sectionsQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "sections"),
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async ({ signal }): Promise<ProgrammeSection[]> => {
      const { data } = await getItems({
        client: ctx.client,
        signal,
        throwOnError: true,
        query: {
          userId: ctx.userId,
          includeItemTypes: ["Movie", "Series"],
          recursive: true,
          fields: ["Genres"],
          enableImageTypes: POSTER,
          imageTypeLimit: 1,
          sortBy: ["Random"],
        },
      });

      const byGenre = new Map<string, BaseItemDto[]>();

      for (const item of data.Items ?? []) {
        for (const genre of item.Genres ?? []) {
          byGenre.set(genre, [...(byGenre.get(genre) ?? []), item]);
        }
      }

      return [...byGenre]
        .toSorted(([a, left], [b, right]) => right.length - left.length || a.localeCompare(b))
        .slice(0, SECTION_COUNT)
        .map(([genre, items]) => ({
          id: `genre:${genre}`,
          title: genre,
          items: items.slice(0, SECTION_ITEMS),
        }));
    },
  });

/** The full item: MediaSources, People, Overview and UserData come back by default. */
export const itemQuery = (ctx: LibraryContext, itemId: ItemId) =>
  queryOptions({
    queryKey: key(ctx, "item", itemId),
    queryFn: async ({ signal }): Promise<BaseItemDto> => {
      const { data } = await getItem({
        client: ctx.client,
        signal,
        throwOnError: true,
        path: { itemId },
        query: { userId: ctx.userId },
      });

      return data;
    },
  });

export const seasonsQuery = (ctx: LibraryContext, seriesId: ItemId) =>
  queryOptions({
    queryKey: key(ctx, "seasons", seriesId),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getSeasons({
        client: ctx.client,
        signal,
        throwOnError: true,
        path: { seriesId },
        query: { userId: ctx.userId, enableImageTypes: POSTER, imageTypeLimit: 1 },
      });

      return data.Items ?? [];
    },
  });

export const episodesQuery = (ctx: LibraryContext, seriesId: ItemId, seasonId: ItemId) =>
  queryOptions({
    queryKey: key(ctx, "episodes", seriesId, seasonId),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getEpisodes({
        client: ctx.client,
        signal,
        throwOnError: true,
        path: { seriesId },
        query: {
          userId: ctx.userId,
          seasonId,
          fields: ["Overview"],
          enableImageTypes: POSTER,
          imageTypeLimit: 1,
        },
      });

      return data.Items ?? [];
    },
  });

const CONTINUE_LIMIT = 24;
const SEARCH_LIMIT = 24;
const EPISODE_HITS = 12;
const PEOPLE_HITS = 12;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** By the server's sort name (which drops "The" and the like), falling back to the name. */
export const bySortName = (items: readonly BaseItemDto[]): BaseItemDto[] =>
  items.toSorted((a, b) =>
    collator.compare(a.SortName ?? a.Name ?? "", b.SortName ?? b.Name ?? "")
  );

// The group a season sorts in: numbered seasons, then Specials (0), then seasons with no number.
const seasonGroup = (index: number | null | undefined): number => {
  if (index === undefined || index === null) {
    return 2;
  }

  return index === 0 ? 1 : 0;
};

/**
 * Seasons as a show is watched: the numbered seasons in order, then Specials (Jellyfin's season 0,
 * where nobody starts a show), then any season without a number.
 */
export const orderSeasons = (seasons: readonly BaseItemDto[]): BaseItemDto[] =>
  seasons.toSorted(
    (a, b) =>
      seasonGroup(a.IndexNumber) - seasonGroup(b.IndexNumber) ||
      (a.IndexNumber ?? 0) - (b.IndexNumber ?? 0)
  );

/**
 * A season's own episodes, in order. With the user's "display specials within seasons" setting the
 * server also lists specials inside a regular season; they stay in Specials (season 0) only.
 */
export const ownEpisodes = (
  seasonNumber: number | null,
  episodes: readonly BaseItemDto[]
): BaseItemDto[] =>
  episodes
    .filter((episode) => seasonNumber === 0 || episode.ParentIndexNumber !== 0)
    .toSorted(
      (a, b) =>
        (a.ParentIndexNumber ?? 0) - (b.ParentIndexNumber ?? 0) ||
        (a.IndexNumber ?? Number.POSITIVE_INFINITY) - (b.IndexNumber ?? Number.POSITIVE_INFINITY)
    );

/** Resume items first, then the next-up episodes not already among them. */
export const mergeContinue = (
  resume: readonly BaseItemDto[],
  nextUp: readonly BaseItemDto[]
): BaseItemDto[] => {
  const resuming = new Set(resume.map((item) => item.Id));

  return [...resume, ...nextUp.filter((item) => !resuming.has(item.Id))];
};

/** A person from /Persons. Jellyfin has no role on the person itself, only on each credit. */
export interface PersonHit {
  readonly id: ItemId;
  readonly name: string;
}

const PersonPage = z.object({
  Items: z.array(z.object({ Id: ItemId, Name: z.string().nullish() })).nullish(),
});

const allOfType = async (
  ctx: LibraryContext,
  type: "Movie" | "Series",
  signal: AbortSignal
): Promise<BaseItemDto[]> => {
  const { data } = await getItems({
    client: ctx.client,
    signal,
    throwOnError: true,
    query: {
      userId: ctx.userId,
      includeItemTypes: [type],
      recursive: true,
      sortBy: ["SortName"],
      ...listed,
    },
  });

  return bySortName(data.Items ?? []);
};

/** Every movie, by sort name. MediaSources are left out: on thousands of films they dominate the payload. */
export const filmsQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "films"),
    queryFn: async ({ signal }) => await allOfType(ctx, "Movie", signal),
  });

/** Every series, by sort name, with its user data (unplayed count, played). */
export const showsQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "shows"),
    queryFn: async ({ signal }) => await allOfType(ctx, "Series", signal),
  });

// Under "resume", so a finished screening refreshes it with the resume row.
export const continueWatchingQuery = (ctx: LibraryContext) =>
  queryOptions({
    queryKey: key(ctx, "resume", "with-next-up"),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const [resume, nextUp] = await Promise.all([
        getResumeItems({
          client: ctx.client,
          signal,
          throwOnError: true,
          query: { userId: ctx.userId, mediaTypes: ["Video"], limit: CONTINUE_LIMIT, ...listed },
        }),
        getNextUp({
          client: ctx.client,
          signal,
          throwOnError: true,
          query: { userId: ctx.userId, limit: CONTINUE_LIMIT, ...listed },
        }),
      ]);

      return mergeContinue(resume.data.Items ?? [], nextUp.data.Items ?? []);
    },
  });

/** A show's seasons in watching order (see orderSeasons). Under "seasons", so a screening refreshes it. */
export const showSeasonsQuery = (ctx: LibraryContext, seriesId: ItemId) =>
  queryOptions({
    queryKey: key(ctx, "seasons", seriesId, "show"),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getSeasons({
        client: ctx.client,
        signal,
        throwOnError: true,
        path: { seriesId },
        query: { userId: ctx.userId, ...listed },
      });

      return orderSeasons(data.Items ?? []);
    },
  });

/** One season's own episodes (see ownEpisodes), in order. */
export const seasonEpisodesQuery = (
  ctx: LibraryContext,
  seriesId: ItemId,
  season: { readonly id: ItemId; readonly number: number | null }
) =>
  queryOptions({
    queryKey: key(ctx, "episodes", seriesId, season.id, "own"),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getEpisodes({
        client: ctx.client,
        signal,
        throwOnError: true,
        path: { seriesId },
        query: {
          userId: ctx.userId,
          seasonId: season.id,
          enableImageTypes: STAGE_IMAGES,
          imageTypeLimit: 1,
          fields: ["Overview", "OriginalTitle"],
        },
      });

      return ownEpisodes(season.number, data.Items ?? []);
    },
  });

/** The series' next episode as the server's NextUp has it (the first when nothing is watched); null when done. */
export const seriesNextUpQuery = (ctx: LibraryContext, seriesId: ItemId) =>
  queryOptions({
    queryKey: key(ctx, "next-up", seriesId),
    queryFn: async ({ signal }): Promise<BaseItemDto | null> => {
      const { data } = await getNextUp({
        client: ctx.client,
        signal,
        throwOnError: true,
        query: { userId: ctx.userId, seriesId, limit: 1, ...listed },
      });

      return data.Items?.[0] ?? null;
    },
  });

/** What a search finds: raw items of each kind, and the people. */
export interface SearchHits {
  readonly shows: readonly BaseItemDto[];
  readonly films: readonly BaseItemDto[];
  readonly episodes: readonly BaseItemDto[];
  readonly people: readonly PersonHit[];
}

/** The server's own search, which matches the name and the original title. */
export const searchQuery = (ctx: LibraryContext, term: string) =>
  queryOptions({
    queryKey: key(ctx, "search", term),
    queryFn: async ({ signal }): Promise<SearchHits> => {
      const find = async (type: "Series" | "Movie" | "Episode", limit: number) => {
        const { data } = await getItems({
          client: ctx.client,
          signal,
          throwOnError: true,
          query: {
            userId: ctx.userId,
            searchTerm: term,
            includeItemTypes: [type],
            recursive: true,
            limit,
            ...listed,
          },
        });

        return data.Items ?? [];
      };

      const [shows, films, episodes, persons] = await Promise.all([
        find("Series", SEARCH_LIMIT),
        find("Movie", SEARCH_LIMIT),
        find("Episode", EPISODE_HITS),
        getPersons({
          client: ctx.client,
          signal,
          throwOnError: true,
          query: { userId: ctx.userId, searchTerm: term, limit: PEOPLE_HITS },
        }),
      ]);

      const people = (PersonPage.parse(persons.data).Items ?? []).map((row) => ({
        id: row.Id,
        name: row.Name ?? "",
      }));

      return { shows, films, episodes, people };
    },
  });

/** The shows and films a person is credited in, by sort name. */
export const creditsQuery = (ctx: LibraryContext, personId: ItemId) =>
  queryOptions({
    queryKey: key(ctx, "credits", personId),
    queryFn: async ({ signal }): Promise<BaseItemDto[]> => {
      const { data } = await getItems({
        client: ctx.client,
        signal,
        throwOnError: true,
        query: {
          userId: ctx.userId,
          personIds: [personId],
          includeItemTypes: ["Series", "Movie"],
          recursive: true,
          sortBy: ["SortName"],
          ...listed,
        },
      });

      return bySortName(data.Items ?? []);
    },
  });

const anonymousClient = (server: ServerUrl): Client =>
  createClient({ baseUrl: server.replace(/\/$/u, "") });

export const publicUsersQuery = (server: ServerUrl) =>
  queryOptions({
    queryKey: ["jellyfin", server, "public-users"] as const,
    queryFn: async ({ signal }): Promise<UserDto[]> => {
      const { data } = await getPublicUsers({
        client: anonymousClient(server),
        signal,
        throwOnError: true,
      });

      return data;
    },
  });

// Validates a typed address. No retries: an unreachable server should say so at once.
export const serverInfoQuery = (server: ServerUrl) =>
  queryOptions({
    queryKey: ["jellyfin", server, "server-info"] as const,
    retry: false,
    queryFn: async ({ signal }): Promise<PublicSystemInfo> => {
      const { data } = await getPublicSystemInfo({
        client: anonymousClient(server),
        signal,
        throwOnError: true,
        retry: 0,
      });

      return data;
    },
  });
