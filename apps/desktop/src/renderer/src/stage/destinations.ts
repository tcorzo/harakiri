import { getRouteApi } from "@tanstack/react-router";

/** The screens the top line leads to. Home is the crane; the rest sit centred in this order. */
export const destinations = ["home", "movies", "search", "shows"] as const;

export type Destination = (typeof destinations)[number];

/** The one owner of the stage's paths. */
export const destinationPath = {
  home: "/next/library",
  movies: "/next/movies",
  search: "/next/search",
  shows: "/next/shows",
} as const satisfies Record<Destination, string>;

export const titlePath = "/next/title/$id" as const;

/**
 * The search screen's route: its `q` and `person` live in the URL. Choosing a person replaces the
 * search with `person` set, never pushes, so Back from a person's credits is the layout's
 * `drop-person`, not history.
 */
export const searchRoute = getRouteApi("/_signedIn/next/search");

/** The title page's route: `from` is the destination it opened over, `episode` where a series opens. */
export const titleRoute = getRouteApi("/_signedIn/next/title/$id");

export const destinationName = {
  home: "Home",
  movies: "Movies",
  search: "Search",
  shows: "Shows",
} as const satisfies Record<Destination, string>;

const destinationPrefix = "a-dest-";

export const destinationKey = (destination: Destination): string =>
  `${destinationPrefix}${destination}`;

export const settingsKey = "a-settings";

/** Home's and a film page's Play, and Home's Details beside it. */
export const playKey = "a-play";
export const detailsKey = "a-details";

/** Search's row of the people it found. Back from a person's credits lands on it. */
export const peopleRowId = "found-people";

/** The keys of the top line: a destination, or the cog. */
export const isTopLineKey = (key: string): boolean =>
  key.startsWith(destinationPrefix) || key === settingsKey;
