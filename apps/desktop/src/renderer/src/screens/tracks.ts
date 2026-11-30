import { classifyFidelity } from "@harakiri/jellyfin";
import type { MediaSourceInfo, MediaStream } from "@harakiri/jellyfin/generated";

/** A track a film can play with, as its sheet lists it. */
export interface TrackOption {
  /** The stream's index in the file, which the screening is started with. */
  readonly index: number;
  readonly label: string;
  readonly detail?: string;
}

/** Jellyfin's index for "no subtitles". */
export const subtitlesOff = -1;

const languages = new Intl.DisplayNames(["en"], { type: "language" });

/** A stream's language in English; its code when `Intl` does not know it. */
export const languageOf = (stream: MediaStream): string => {
  const code = stream.Language;

  if (code === undefined || code === null || code === "" || code === "und") {
    return "Unknown language";
  }

  try {
    return languages.of(code) ?? code;
  } catch {
    return code;
  }
};

const indexed = (stream: MediaStream): stream is MediaStream & { readonly Index: number } =>
  stream.Index !== undefined && stream.Index !== null;

/** The sound's format and channels, as the programme notes name them; null when it is unknown. */
const formatOf = (source: MediaSourceInfo, index: number): string | null => {
  const sound = classifyFidelity(source, { audioStreamIndex: index })?.sound ?? null;

  if (sound === null) {
    return null;
  }

  const format = sound.format === "Other" ? sound.codec.toUpperCase() : sound.format;
  const parts = [format, sound.channels].filter((part) => part !== null && part !== "");

  return parts.length === 0 ? null : parts.join(" ");
};

/** The sound tracks, named the way the programme notes name them: language, then format and channels. */
export const audioOptions = (source: MediaSourceInfo | undefined): TrackOption[] =>
  source === undefined
    ? []
    : (source.MediaStreams ?? [])
        .filter((stream) => stream.Type === "Audio")
        .filter(indexed)
        .map((stream) => ({
          index: stream.Index,
          label: [languageOf(stream), formatOf(source, stream.Index)]
            .filter((part) => part !== null)
            .join(" · "),
          detail: stream.IsDefault === true ? "Default" : (stream.Title ?? undefined),
        }));

/** Off, then the subtitles by language and purpose; the file format is not a choice anyone makes. */
export const subtitleOptions = (source: MediaSourceInfo | undefined): TrackOption[] => [
  { index: subtitlesOff, label: "Off" },
  ...(source?.MediaStreams ?? [])
    .filter((stream) => stream.Type === "Subtitle")
    .filter(indexed)
    .map((stream) => ({
      index: stream.Index,
      label: [
        languageOf(stream),
        ...(stream.IsForced === true ? ["Forced"] : []),
        ...(stream.IsHearingImpaired === true ? ["SDH"] : []),
      ].join(" · "),
      detail: stream.IsExternal === true ? "Sidecar file" : undefined,
    })),
];

/**
 * The subtitle a film starts on: the file's default when it is one of the choices, else Off, so
 * the line on the page and the subtitle the screening starts with are always the same.
 */
export const startingSubtitle = (
  source: MediaSourceInfo | undefined,
  options: readonly TrackOption[]
): number => {
  const preferred = source?.DefaultSubtitleStreamIndex;

  return options.some((option) => option.index === preferred)
    ? (preferred ?? subtitlesOff)
    : subtitlesOff;
};

/** The option a choice names; undefined when it names none, as a null audio choice does. */
export const optionAt = (
  options: readonly TrackOption[],
  index: number | null
): TrackOption | undefined => options.find((option) => option.index === index);
