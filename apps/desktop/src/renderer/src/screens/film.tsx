import { classifyFidelity } from "@harakiri/jellyfin";
import type { ItemId } from "@harakiri/jellyfin";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { programmeNotes } from "../data/entry";
import { titleQuery } from "../data/queries";
import { useSignedIn } from "../data/session";
import { StagePlayAction, StageQuietAction } from "../shelf/actions";
import { NotesLine } from "../shelf/notes";
import { useCurrentDestination } from "../stage/current";
import { playKey } from "../stage/destinations";
import type { Destination } from "../stage/destinations";
import { useMoveGuard } from "../stage/moves";
import type { MoveRule } from "../stage/moves";
import { useTitleArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { TrackPicker } from "../title/track-picker";
import { focusFirst } from "../ui/focus";
import { playStandsAlone, TitleFrame } from "./title";
import { audioOptions, optionAt, startingSubtitle, subtitleOptions } from "./tracks";
import type { TrackOption } from "./tracks";

export const startKey = "a-film-start";
export const audioKey = "a-film-audio";
export const subtitlesKey = "a-film-subtitles";

/** Where a press lands on a film page: the destination it opened over, and the quiet line's keys. */
export interface FilmPlace {
  readonly from: Destination;
  /** The quiet line under Play, left to right. */
  readonly quiet: readonly string[];
}

/**
 * Play stands alone, and Down from it reaches the quiet line. The quiet line runs sideways within
 * itself, Up returns to Play, and it never runs on into the top line or off its ends.
 */
export const filmMove: MoveRule<FilmPlace> = (direction, key, { from, quiet }) => {
  if (key === playKey) {
    return direction === "down" ? quiet : playStandsAlone(direction, key, from);
  }

  const at = key === null ? -1 : quiet.indexOf(key);

  if (at === -1) {
    return null;
  }

  if (direction === "up") {
    return [playKey];
  }

  const next = direction === "down" ? undefined : quiet[at + (direction === "left" ? -1 : 1)];

  return next === undefined ? "stay" : [next];
};

/** The tracks a film page lets you choose. */
type Track = "audio" | "subtitle";

/** The tracks chosen: the sound, null when no stream is known to play, and the subtitle. */
interface Chosen {
  readonly audio: number | null;
  readonly subtitle: number;
}

/** Each track's sheet: its name, and the quiet action that opens it, which takes focus back. */
const trackSheets = {
  audio: { title: "Sound", opener: audioKey },
  subtitle: { title: "Subtitles", opener: subtitlesKey },
} as const satisfies Record<Track, { readonly title: string; readonly opener: string }>;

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
  audio,
  subtitles,
  onPlay,
  onPick,
}: {
  readonly title: string;
  /** Where Resume starts, in ticks; null for a film not begun. */
  readonly resumeAt: number | null;
  /** The sound track chosen, or null when the file has only one. */
  readonly audio: string | null;
  readonly subtitles: string;
  readonly onPlay: (start: number) => void;
  readonly onPick: (track: Track) => void;
}) => {
  const from = useCurrentDestination();
  const verb = resumeAt === null ? "Play" : "Resume";

  const quiet = [
    resumeAt === null ? null : startKey,
    audio === null ? null : audioKey,
    subtitlesKey,
  ].filter((key) => key !== null);

  useMoveGuard(filmMove, { from, quiet });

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
        {audio === null ? null : (
          <StageQuietAction
            focusKey={audioKey}
            label={`Sound: ${audio}`}
            onPress={() => {
              onPick("audio");
            }}
          >
            <Choice name="Sound" value={audio} />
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
 * no file, so it says so in place of the actions. It arrives on what it was left on, else Play.
 */
export const FilmStage = ({ id }: { readonly id: ItemId }) => {
  const ctx = useSignedIn();
  const navigate = useNavigate();

  const {
    data: { entry, item },
  } = useSuspenseQuery(titleQuery(ctx, id));

  useTitleArrival(id, playKey);

  const source = item.MediaSources?.[0];

  const options: Record<Track, readonly TrackOption[]> = {
    audio: audioOptions(source),
    subtitle: subtitleOptions(source),
  };

  const [chosen, setChosen] = useState<Chosen>(() => ({
    audio: entry.fidelity?.sound?.streamIndex ?? null,
    subtitle: startingSubtitle(source, options.subtitle),
  }));

  const [picking, setPicking] = useState<Track | null>(null);

  const { audio, subtitle } = chosen;
  const fidelity = classifyFidelity(source, audio === null ? {} : { audioStreamIndex: audio });

  const play = (start: number): void => {
    void navigate({
      to: "/screening/$id",
      params: { id: entry.id },
      search: audio === null ? { start, subtitle } : { start, audio, subtitle },
    });
  };

  // Closing the sheet unmounts the focused track, so focus goes back to what opened it.
  const closePicker = (track: Track): void => {
    setPicking(null);
    focusFirst(trackSheets[track].opener, playKey);
  };

  return (
    <TitleFrame entry={entry} server={ctx.server}>
      <div className="flex flex-col gap-7 pb-[1rem]">
        <TitleMark entry={entry} server={ctx.server} size="page" />
        {entry.kind === "Episode" ? (
          <p className="text-body text-paper m-0 font-[540]">{entry.title}</p>
        ) : null}
        <NotesLine facts={programmeNotes(entry, fidelity)} seen={entry.played} />
        {entry.overview === null ? null : (
          <p className="text-body text-paper-dim m-0 line-clamp-3 max-w-[56ch]">{entry.overview}</p>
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
            audio={
              options.audio.length > 1 ? (optionAt(options.audio, audio)?.label ?? "Default") : null
            }
            subtitles={optionAt(options.subtitle, subtitle)?.label ?? "Off"}
            onPlay={play}
            onPick={setPicking}
          />
        )}
      </div>
      {picking === null ? null : (
        <TrackPicker
          key={picking}
          title={trackSheets[picking].title}
          options={options[picking]}
          chosen={chosen[picking]}
          onChoose={(index) => {
            setChosen((was) => ({ ...was, [picking]: index }));
            closePicker(picking);
          }}
          onClose={() => {
            closePicker(picking);
          }}
        />
      )}
    </TitleFrame>
  );
};
