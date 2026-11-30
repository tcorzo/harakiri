import { classifyFidelity } from "@harakiri/jellyfin";
import type { ItemId } from "@harakiri/jellyfin";
import type { MediaSourceInfo, MediaStream } from "@harakiri/jellyfin/generated";
import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { programmeNotes } from "../data/entry";
import { titleQuery } from "../data/queries";
import { useSignedIn } from "../data/session";
import { useNavigationGuard } from "../input/handlers";
import { StagePlayAction, StageQuietAction } from "../shelf/actions";
import { NotesLine } from "../shelf/notes";
import { useCurrentDestination } from "../stage/current";
import { destinationKey, playKey } from "../stage/destinations";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { TrackPicker } from "../title/track-picker";
import type { TrackOption } from "../title/track-picker";
import { focusFirst } from "../ui/focus";

/** Jellyfin's index for "no subtitles". */
const subtitlesOff = -1;

const startKey = "a-film-start";
const soundKey = "a-film-sound";
const subtitlesKey = "a-film-subtitles";

const languages = new Intl.DisplayNames(["en"], { type: "language" });

const languageOf = (stream: MediaStream): string => {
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

/** Sound tracks named the way the programme notes name them: language, then format and channels. */
const audioOptions = (source: MediaSourceInfo | undefined): TrackOption[] =>
  (source?.MediaStreams ?? [])
    .filter(
      (stream) => stream.Type === "Audio" && stream.Index !== undefined && stream.Index !== null
    )
    .map((stream) => {
      const index = stream.Index ?? 0;
      const sound = classifyFidelity(source, { audioStreamIndex: index })?.sound ?? null;

      const format =
        sound === null
          ? null
          : [sound.format === "Other" ? sound.codec.toUpperCase() : sound.format, sound.channels]
              .filter((part) => part !== null)
              .join(" ");

      const extra = stream.IsDefault === true ? "Default" : (stream.Title ?? undefined);

      return {
        index,
        label: [languageOf(stream), format].filter((part) => part !== null).join(" · "),
        detail: extra,
      };
    });

/** Subtitles by language and purpose; the file format is not a choice anyone makes. */
const subtitleOptions = (source: MediaSourceInfo | undefined): TrackOption[] => [
  { index: subtitlesOff, label: "Off" },
  ...(source?.MediaStreams ?? []).flatMap((stream) => {
    if (stream.Type !== "Subtitle" || stream.Index === undefined || stream.Index === null) {
      return [];
    }

    const flags = [
      stream.IsForced === true ? "Forced" : null,
      stream.IsHearingImpaired === true ? "SDH" : null,
    ].filter((flag) => flag !== null);

    return [
      {
        index: stream.Index,
        label: [languageOf(stream), ...flags].join(" · "),
        detail: stream.IsExternal === true ? "Sidecar file" : undefined,
      },
    ];
  }),
];

type Picking = "none" | "audio" | "subtitle";

/** A quiet action's name and its value: the name a step back in the same colour, so it holds on the focus plate too. */
const Choice = ({ name, value }: { readonly name: string; readonly value: string }) => (
  <>
    <span className="opacity-70">{name}</span>
    <span className="max-w-[22rem] truncate">{value}</span>
  </>
);

/**
 * Play alone on its line, and the quiet line under it: From the start for a film begun, then the
 * sound (only where there is a choice) and the subtitles.
 */
const FilmActions = ({
  title,
  resumeAt,
  sound,
  subtitles,
  onPlay,
  onPick,
}: {
  readonly title: string;
  /** Where Resume starts, in ticks; null for a film not begun. */
  readonly resumeAt: number | null;
  /** The sound track chosen, or null when the file has only one. */
  readonly sound: string | null;
  readonly subtitles: string;
  readonly onPlay: (start: number) => void;
  readonly onPick: (picking: Picking) => void;
}) => {
  const above = destinationKey(useCurrentDestination());
  const verb = resumeAt === null ? "Play" : "Resume";

  // The quiet line, left to right.
  const quiet = [
    resumeAt === null ? null : startKey,
    sound === null ? null : soundKey,
    subtitlesKey,
  ].filter((key) => key !== null);

  useEffect(() => {
    focusFirst(playKey);
  }, []);

  // Play stands alone: sideways stays, up returns to the destination the film opened from, and
  // down reaches the quiet line. The quiet line never runs on into the top line.
  useNavigationGuard((direction) => {
    const key = getCurrentFocusKey();

    if (key === playKey) {
      if (direction === "up") {
        return focusFirst(above);
      }

      return direction === "down" ? focusFirst(...quiet) : true;
    }

    const at = quiet.indexOf(key);

    if (at === -1) {
      return false;
    }

    if (direction === "up") {
      return focusFirst(playKey);
    }

    const next = direction === "down" ? undefined : quiet[at + (direction === "left" ? -1 : 1)];

    return next === undefined ? true : focusFirst(next);
  });

  return (
    <div className="flex flex-col gap-2 pt-2">
      <div className="flex">
        <StagePlayAction
          focusKey={playKey}
          label={`${verb} ${title}`}
          onPress={() => {
            onPlay(resumeAt ?? 0);
          }}
        >
          {verb}
        </StagePlayAction>
      </div>
      {/* The quiet line's type sits on the column's edge; its plate reaches past it. */}
      <div className="-ml-5 flex items-center gap-2">
        {resumeAt === null ? null : (
          <StageQuietAction
            focusKey={startKey}
            label="Play from the start"
            onPress={() => {
              onPlay(0);
            }}
          >
            From the start
          </StageQuietAction>
        )}
        {sound === null ? null : (
          <StageQuietAction
            focusKey={soundKey}
            label={`Sound: ${sound}`}
            onPress={() => {
              onPick("audio");
            }}
          >
            <Choice name="Sound" value={sound} />
          </StageQuietAction>
        )}
        <StageQuietAction
          focusKey={subtitlesKey}
          label={`Subtitles: ${subtitles}`}
          onPress={() => {
            onPick("subtitle");
          }}
        >
          <Choice name="Subtitles" value={subtitles} />
        </StageQuietAction>
      </div>
    </div>
  );
};

/**
 * A film's page: its logo, one line of notes, the overview, and Play. A box set or a folder has
 * no file, so it says so in place of the actions.
 */
export const FilmStage = ({ id }: { readonly id: ItemId }) => {
  const ctx = useSignedIn();
  const navigate = useNavigate();

  const {
    data: { entry, item },
  } = useSuspenseQuery(titleQuery(ctx, id));

  const source = item.MediaSources?.[0];
  const audioChoices = audioOptions(source);
  const subtitleChoices = subtitleOptions(source);

  const [audio, setAudio] = useState<number | null>(entry.fidelity?.sound?.streamIndex ?? null);
  const [subtitle, setSubtitle] = useState(source?.DefaultSubtitleStreamIndex ?? subtitlesOff);
  const [picking, setPicking] = useState<Picking>("none");

  const fidelity = classifyFidelity(source, audio === null ? {} : { audioStreamIndex: audio });

  const play = (start: number): void => {
    void navigate({
      to: "/screening/$id",
      params: { id: entry.id },
      search: audio === null ? { start, subtitle } : { start, audio, subtitle },
    });
  };

  // Closing the sheet unmounts the focused track, so focus goes back to what opened it.
  const closePicker = (opener: string): void => {
    setPicking("none");
    focusFirst(opener, playKey);
  };

  const audioLabel = audioChoices.find((o) => o.index === audio)?.label ?? "Default";
  const subtitleLabel = subtitleChoices.find((o) => o.index === subtitle)?.label ?? "Off";

  const picker = (): ReactNode => {
    if (picking === "audio") {
      return (
        <TrackPicker
          title="Sound"
          options={audioChoices}
          chosen={audio ?? -2}
          onChoose={(index) => {
            setAudio(index);
            closePicker(soundKey);
          }}
          onClose={() => {
            closePicker(soundKey);
          }}
        />
      );
    }

    if (picking === "subtitle") {
      return (
        <TrackPicker
          title="Subtitles"
          options={subtitleChoices}
          chosen={subtitle}
          onChoose={(index) => {
            setSubtitle(index);
            closePicker(subtitlesKey);
          }}
          onClose={() => {
            closePicker(subtitlesKey);
          }}
        />
      );
    }

    return null;
  };

  return (
    <main aria-label={entry.title} className="absolute inset-0">
      <Backdrop url={entry.backdrop === null ? null : backdropUrl(ctx.server, entry.backdrop)} />
      <InkField deep />
      <div className="px-safe-x pb-safe-y absolute inset-0 flex flex-col justify-end gap-10 pt-[calc(var(--spacing-safe-y)+5.5rem)]">
        <div className="flex flex-col gap-7 pb-[1rem]">
          <TitleMark entry={entry} server={ctx.server} size="page" />
          {entry.kind === "Episode" ? (
            <p className="text-body text-paper m-0 font-[540]">{entry.title}</p>
          ) : null}
          <NotesLine facts={programmeNotes(entry, fidelity)} seen={entry.played} />
          {entry.overview === null ? null : (
            <p className="text-body text-paper-dim m-0 line-clamp-3 max-w-[56ch]">
              {entry.overview}
            </p>
          )}
          {source === undefined ? (
            // A server entry that is not a film (a box set, a folder) has no file to screen.
            <p className="text-body text-paper-dim m-0 pt-2">
              There is no file to play for this entry.
            </p>
          ) : (
            <FilmActions
              title={entry.title}
              resumeAt={entry.progress === null ? null : entry.positionTicks}
              sound={audioChoices.length > 1 ? audioLabel : null}
              subtitles={subtitleLabel}
              onPlay={play}
              onPick={setPicking}
            />
          )}
        </div>
      </div>
      {picker()}
    </main>
  );
};
