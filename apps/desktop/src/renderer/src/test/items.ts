import { ItemId } from "@harakiri/jellyfin";
import type { BaseItemDto, VideoRangeType } from "@harakiri/jellyfin/generated";
import { pick } from "es-toolkit";

/*
 * Raw server items for seeding a stage test, as Jellyfin sends them: invented names ("Film 1"),
 * valid ids, and only the fields a test asks for. Row queries send no streams; a title's own
 * query does, so `streams` is opt-in.
 */

/** The picture and the one sound track a file carries. */
export interface RawStreams {
  readonly range: VideoRangeType;
  readonly audio: { readonly Codec: string; readonly Profile?: string; readonly Channels: number };
}

/** A film's or a series' own art. A season and its episodes take their series'. */
export interface RawArt {
  readonly backdrop?: boolean;
  readonly logo?: boolean;
}

export interface RawPlayable {
  /** Partly watched: the share played, between 0 and 1. */
  readonly resume?: number;
  readonly played?: boolean;
  readonly streams?: RawStreams;
}

export interface RawUnplayed {
  readonly unplayed?: number;
}

const filmTicks = 72_000_000_000;
const episodeTicks = 27_000_000_000;

const hex = (n: number, width: number): string => n.toString(16).padStart(width, "0");

/** The id a raw item carries, as the app's branded type. */
export const idOf = (item: BaseItemDto): ItemId => ItemId.parse(item.Id);

const playback = (
  id: string,
  ticks: number,
  { resume, played = false }: RawPlayable
): BaseItemDto => ({
  RunTimeTicks: ticks,
  UserData: {
    Key: id,
    Played: played,
    PlaybackPositionTicks: resume === undefined ? 0 : Math.round(ticks * resume),
    PlayedPercentage: resume === undefined ? null : resume * 100,
  },
});

const mediaSources = (streams: RawStreams | undefined): BaseItemDto =>
  streams === undefined
    ? {}
    : {
        MediaSources: [
          {
            MediaStreams: [
              {
                Type: "Video",
                Width: 3840,
                Height: 2160,
                VideoRange: streams.range === "SDR" ? "SDR" : "HDR",
                VideoRangeType: streams.range,
              },
              { Type: "Audio", Index: 1, ...streams.audio },
            ],
          },
        ],
      };

/** Primary, and a backdrop and logo of its own when asked. */
const ownArt = (n: string, { backdrop = false, logo = false }: RawArt): BaseItemDto => ({
  ImageTags: logo ? { Primary: `primary-${n}`, Logo: `logo-${n}` } : { Primary: `primary-${n}` },
  BackdropImageTags: backdrop ? [`backdrop-${n}`] : [],
});

/** A series' name and art, as Jellyfin hands them down to its seasons and episodes. */
const seriesArt = (series: BaseItemDto): BaseItemDto => ({
  SeriesId: series.Id,
  SeriesName: series.Name,
  SeriesPrimaryImageTag: series.ImageTags?.Primary,
  // With no tag, the item has no art of its series' to take.
  ParentBackdropItemId: series.Id,
  ParentBackdropImageTags: series.BackdropImageTags ?? [],
  ParentLogoItemId: series.Id,
  ParentLogoImageTag: series.ImageTags?.Logo ?? null,
});

export const rawFilm = (n: number, options: RawPlayable & RawArt = {}): BaseItemDto => {
  const id = `a${hex(n, 31)}`;

  return {
    Id: id,
    Type: "Movie",
    Name: `Film ${n}`,
    SortName: `Film ${n}`,
    ProductionYear: 2000 + n,
    Overview: `What happens in Film ${n}.`,
    ...ownArt(`film-${n}`, options),
    ...playback(id, filmTicks, options),
    ...mediaSources(options.streams),
  };
};

export const rawSeries = (n: number, options: RawArt & RawUnplayed = {}): BaseItemDto => ({
  Id: `b${hex(n, 31)}`,
  Type: "Series",
  Name: `Series ${n}`,
  SortName: `Series ${n}`,
  ProductionYear: 2000 + n,
  Overview: `What happens in Series ${n}.`,
  ...ownArt(`series-${n}`, options),
  UserData: { Key: `b${hex(n, 31)}`, Played: false, UnplayedItemCount: options.unplayed ?? 0 },
});

/** Season `number` of `series` (0 is Specials). */
export const rawSeason = (
  series: BaseItemDto,
  number: number,
  options: RawUnplayed = {}
): BaseItemDto => {
  const id = `c${(series.Id ?? "").slice(1, 28)}${hex(number, 4)}`;

  return {
    Id: id,
    Type: "Season",
    Name: number === 0 ? "Specials" : `Season ${number}`,
    IndexNumber: number,
    ...seriesArt(series),
    ImageTags: { Primary: `primary-${series.Id}-${number}` },
    UserData: { Key: id, Played: false, UnplayedItemCount: options.unplayed ?? 0 },
  };
};

/** Episode `number` of `season`, which carries its series' id, name and art. */
export const rawEpisode = (
  season: BaseItemDto,
  number: number,
  options: RawPlayable = {}
): BaseItemDto => {
  const id = `d${(season.Id ?? "").slice(1, 28)}${hex(number, 4)}`;

  return {
    Id: id,
    Type: "Episode",
    Name: `Episode ${number}`,
    SortName: `Episode ${number}`,
    Overview: `What happens in Episode ${number}.`,
    SeasonId: season.Id,
    ParentIndexNumber: season.IndexNumber,
    IndexNumber: number,
    ...pick(season, [
      "SeriesId",
      "SeriesName",
      "SeriesPrimaryImageTag",
      "ParentBackdropItemId",
      "ParentBackdropImageTags",
      "ParentLogoItemId",
      "ParentLogoImageTag",
    ]),
    // An episode's Primary is its still.
    ImageTags: { Primary: `still-${season.Id}-${number}` },
    ...playback(id, episodeTicks, options),
    ...mediaSources(options.streams),
  };
};

export const rawPerson = (n: number): BaseItemDto => ({
  Id: `e${hex(n, 31)}`,
  Type: "Person",
  Name: `Person ${n}`,
});
