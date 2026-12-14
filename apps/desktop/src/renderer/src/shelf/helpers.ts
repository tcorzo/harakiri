import type { Entry, NoteFact } from "../data/entry";

/**
 * Shows in progress: a series Continue Watching holds an episode of (something in it is seen and
 * something is not), which Jellyfin still counts unplayed.
 */
export const showsInProgress = (
  shows: readonly Entry[],
  continuing: readonly Entry[]
): readonly Entry[] => {
  const started = new Set(
    continuing.flatMap((entry) => (entry.series === null ? [] : [entry.series.id]))
  );

  return shows.filter(
    (show) => started.has(show.id) && (show.unplayedCount ?? 0) > 0 && !show.played
  );
};

/**
 * The rail letter a title files under, from its sort name (`Entry.sortName`): its first letter
 * without accents, or # for anything else.
 */
export const initialOf = (sortName: string): string => {
  const first = sortName.normalize("NFD").charAt(0).toUpperCase();

  return /[A-Z]/u.test(first) ? first : "#";
};

/** In the grid's own order: titles that open on a figure sort before A, so # leads the rail. */
export const alphabet: readonly string[] = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")];

/**
 * The one line under a series title: its original title when it has one, and its first year. The
 * season count, the unseen count and the seen tick are left to the season select and the episodes.
 */
export const seriesLine = (series: Entry): NoteFact[] => {
  const original = series.originalTitle;

  return [
    ...(original === null ? [] : [{ text: original }]),
    ...(series.year === null ? [] : [{ text: String(series.year) }]),
  ];
};

/** The episode number inside its season: the season is the select's, so the row prints only this. */
export const episodeNumber = (entry: Entry): string =>
  entry.series?.episode === null || entry.series?.episode === undefined
    ? ""
    : String(entry.series.episode);

/** The code Play names: "S7 E9", without padding, since it is read across the room. */
export const shortCode = (entry: Entry): string | null => {
  const s = entry.series;

  return s === null || s.season === null || s.episode === null
    ? null
    : `S${s.season} E${s.episode}`;
};
