import type { MediaSourceInfo, MediaStream } from "@harakiri/jellyfin/generated";
import { describe, expect, it } from "vitest";

import {
  audioOptions,
  languageOf,
  startingSubtitle,
  subtitleOptions,
  subtitlesOff,
} from "./tracks";

const video: MediaStream = { Type: "Video", Index: 0, Width: 1920, Height: 1080 };

const source = (...streams: MediaStream[]): MediaSourceInfo => ({
  MediaStreams: [video, ...streams],
});

describe(languageOf, () => {
  it("names a language in English", () => {
    expect(languageOf({ Language: "jpn" })).toBe("Japanese");
  });

  it.each([
    ["und", "und"],
    ["empty", ""],
    ["missing", undefined],
  ])("calls a %s language unknown", (_name, code) => {
    expect(languageOf({ Language: code })).toBe("Unknown language");
  });

  it("keeps a code Intl cannot read", () => {
    expect(languageOf({ Language: "not a code!" })).toBe("not a code!");
  });
});

describe(audioOptions, () => {
  it("names a track by language, format and channels, and marks the default", () => {
    expect(
      audioOptions(
        source(
          { Type: "Audio", Index: 1, Codec: "ac3", Channels: 6, Language: "eng", IsDefault: true },
          {
            Type: "Audio",
            Index: 2,
            Codec: "aac",
            Channels: 2,
            Language: "fra",
            Title: "Commentary",
          }
        )
      )
    ).toStrictEqual([
      { index: 1, label: "English · AC3 5.1", detail: "Default" },
      { index: 2, label: "French · AAC 2.0", detail: "Commentary" },
    ]);
  });

  it("names an unknown codec by its own name", () => {
    expect(
      audioOptions(
        source({ Type: "Audio", Index: 1, Codec: "wavpack", Channels: 2, Language: "eng" })
      )
    ).toStrictEqual([{ index: 1, label: "English · WAVPACK 2.0", detail: undefined }]);
  });

  it("drops a track with no index, which cannot be asked for", () => {
    expect(audioOptions(source({ Type: "Audio", Codec: "ac3", Language: "eng" }))).toStrictEqual(
      []
    );
  });

  it("has nothing to offer without a file", () => {
    expect(audioOptions(undefined)).toStrictEqual([]);
  });
});

describe(subtitleOptions, () => {
  it("starts with Off and names Forced, SDH and a sidecar file", () => {
    expect(
      subtitleOptions(
        source(
          { Type: "Subtitle", Index: 3, Language: "eng", IsForced: true },
          {
            Type: "Subtitle",
            Index: 4,
            Language: "eng",
            IsHearingImpaired: true,
            IsExternal: true,
          },
          { Type: "Subtitle", Index: 5, Language: "und" }
        )
      )
    ).toStrictEqual([
      { index: subtitlesOff, label: "Off" },
      { index: 3, label: "English · Forced", detail: undefined },
      { index: 4, label: "English · SDH", detail: "Sidecar file" },
      { index: 5, label: "Unknown language", detail: undefined },
    ]);
  });
});

/** A file with one English subtitle, stream 3, that prefers `preferred`. */
const file = (preferred: number | null): MediaSourceInfo => ({
  ...source({ Type: "Subtitle", Index: 3, Language: "eng" }),
  DefaultSubtitleStreamIndex: preferred,
});

describe(startingSubtitle, () => {
  it("starts on the file's default subtitle", () => {
    expect(startingSubtitle(file(3), subtitleOptions(file(3)))).toBe(3);
  });

  it("starts on Off when the default is not one of the choices", () => {
    expect(startingSubtitle(file(7), subtitleOptions(file(7)))).toBe(subtitlesOff);
  });

  it("starts on Off with no default", () => {
    expect(startingSubtitle(file(null), subtitleOptions(file(null)))).toBe(subtitlesOff);
  });
});
