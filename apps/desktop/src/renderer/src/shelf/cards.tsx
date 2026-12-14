import type { ServerUrl } from "@harakiri/jellyfin";
import { useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import type { ComponentType } from "react";

import { episodeCode, imageUrl } from "../data/entry";
import type { Entry, ImageRef } from "../data/entry";
import { CheckCircleMark } from "../ui/glyphs";
import { remPx } from "../ui/marks";
import { episodeNumber } from "./helpers";

/*
 * The stage's cards. Focus is the Lift `ui/focus.css` draws on the picture (.af-pic) and the label
 * (.af-label); an episode prints only what its row does not already say.
 */

/** The room between two cards in a row. */
export const cardGapRem = 2;

// Each card's width, which its picture is fetched at and its row's pitch is built from.
const posterRem = 13.5;
const stillRem = 24;
const episodeRem = 18;

const widthOf = (rem: number) => ({ width: `${rem}rem` });

export interface CardProps {
  readonly entry: Entry;
  readonly server: ServerUrl;
  readonly focusKey: string;
  readonly onFocus: () => void;
  readonly onPress: () => void;
}

const Picture = ({
  server,
  image,
  widthRem,
  className,
}: {
  readonly server: ServerUrl;
  readonly image: ImageRef | null;
  readonly widthRem: number;
  readonly className: string;
}) =>
  image === null ? (
    <span aria-hidden="true" className={`${className} bg-ink-raised block`} />
  ) : (
    <img
      alt=""
      decoding="async"
      loading="lazy"
      src={imageUrl(server, image, widthRem * remPx())}
      className={`${className} bg-ink-raised block object-cover`}
    />
  );

const Progress = ({ progress }: { readonly progress: number | null }) =>
  progress === null ? null : (
    <span aria-hidden="true" className="bg-ink/70 absolute inset-x-0 bottom-0 h-[0.375rem]">
      <span
        className="bg-paper block h-full origin-left"
        style={{ transform: `scaleX(${progress})` }}
      />
    </span>
  );

/** The seen mark on a picture with no text, in its corner, on a shade of its own shape. */
const SeenCorner = () => (
  <span
    aria-hidden="true"
    className="bg-shade text-paper absolute right-2 bottom-2 grid size-7 place-items-center rounded-full"
  >
    <CheckCircleMark />
  </span>
);

const spokenName = (entry: Entry): string =>
  [
    entry.kind === "Episode" && entry.series !== null
      ? `${entry.series.name}, ${episodeCode(entry) ?? ""}, ${entry.title}`
      : entry.title,
    entry.played ? "seen" : null,
    entry.progress === null ? null : "started",
  ]
    .filter((part) => part !== null)
    .join(", ");

/** A poster: a film or a series, its picture alone and its name spoken. */
export const PosterCard = ({ entry, server, focusKey, onFocus, onPress }: CardProps) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey, onFocus });

  return (
    <button
      ref={ref}
      type="button"
      data-af="pic"
      aria-label={spokenName(entry)}
      onClick={onPress}
      className="block text-left"
      style={widthOf(posterRem)}
    >
      <span className="af-pic">
        <Picture
          server={server}
          image={entry.poster}
          widthRem={posterRem}
          className="aspect-[2/3] w-full"
        />
        {entry.played ? <SeenCorner /> : null}
      </span>
    </button>
  );
};

/**
 * A still with its progress rule, for Continue Watching: the series name and the code under an
 * episode, nothing under a film. The rule already says how far in; minutes are not repeated.
 */
export const StillCard = ({ entry, server, focusKey, onFocus, onPress }: CardProps) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey, onFocus });
  const episode = entry.kind === "Episode";

  return (
    <button
      ref={ref}
      type="button"
      data-af="pic"
      aria-label={spokenName(entry)}
      onClick={onPress}
      className="flex flex-col gap-3 text-left"
      style={widthOf(stillRem)}
    >
      <span className="af-pic">
        <Picture
          server={server}
          image={entry.still}
          widthRem={stillRem}
          className="aspect-video w-full"
        />
        <Progress progress={entry.progress} />
        {!episode && entry.played ? <SeenCorner /> : null}
      </span>
      {episode ? (
        <span className="flex items-baseline gap-3">
          <span className="af-label text-body text-paper-dim truncate font-[540]">
            {entry.series?.name ?? entry.title}
          </span>
          <span className="text-caption text-paper-faint ml-auto shrink-0 font-[500]">
            {episodeCode(entry)}
          </span>
        </span>
      ) : null}
    </button>
  );
};

/**
 * An episode on its series page: a smaller still, and one line under it, its number in the season
 * and its name. The season is the select's, the series is the page's, so neither is repeated.
 */
export const EpisodeCard = ({ entry, server, focusKey, onFocus, onPress }: CardProps) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey, onFocus });

  return (
    <button
      ref={ref}
      type="button"
      data-af="pic"
      aria-label={spokenName(entry)}
      onClick={onPress}
      className="flex flex-col gap-3 text-left"
      style={widthOf(episodeRem)}
    >
      <span className="af-pic">
        <Picture
          server={server}
          image={entry.still}
          widthRem={episodeRem}
          className="aspect-video w-full"
        />
        <Progress progress={entry.progress} />
      </span>
      <span className="flex items-baseline gap-3">
        <span className="text-caption text-paper-faint w-[1.75ch] shrink-0 text-right font-[520]">
          {episodeNumber(entry)}
        </span>
        <span className="af-label text-body text-paper-dim min-w-0 truncate font-[500]">
          {entry.title}
        </span>
        {entry.played ? <CheckCircleMark className="text-paper-dim ml-auto shrink-0" /> : null}
      </span>
    </button>
  );
};

/** An episode found by search: its own name, then the series and code it belongs to. */
export const SearchEpisodeCard = ({ entry, server, focusKey, onFocus, onPress }: CardProps) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey, onFocus });

  return (
    <button
      ref={ref}
      type="button"
      data-af="pic"
      aria-label={spokenName(entry)}
      onClick={onPress}
      className="flex flex-col gap-3 text-left"
      style={widthOf(stillRem)}
    >
      <span className="af-pic">
        <Picture
          server={server}
          image={entry.still}
          widthRem={stillRem}
          className="aspect-video w-full"
        />
        <Progress progress={entry.progress} />
      </span>
      <span className="flex items-baseline gap-3">
        <span className="af-label text-body text-paper-dim min-w-0 truncate font-[540]">
          {entry.title}
        </span>
        {entry.played ? <CheckCircleMark className="text-paper-dim shrink-0" /> : null}
      </span>
      <span className="text-caption text-paper-faint -mt-2 flex gap-3 font-[500]">
        <span className="truncate">{entry.series?.name}</span>
        <span className="shrink-0">{episodeCode(entry)}</span>
      </span>
    </button>
  );
};

/** A row's card and its geometry: the pitch (the card's width plus the gap) and the row's height. */
export interface RowPreset {
  readonly Card: ComponentType<CardProps>;
  readonly pitchRem: number;
  readonly heightRem: number;
}

/** Films and shows: Recently Added, Shows, Movies, and search's titles. */
export const posterRow: RowPreset = {
  Card: PosterCard,
  pitchRem: posterRem + cardGapRem,
  heightRem: 21,
};

/** Continue Watching. */
export const stillRow: RowPreset = {
  Card: StillCard,
  pitchRem: stillRem + cardGapRem,
  heightRem: 19.5,
};

/** A season's episodes on the series page. */
export const episodeRow: RowPreset = {
  Card: EpisodeCard,
  pitchRem: episodeRem + cardGapRem,
  heightRem: 13.5,
};

/** Episodes found by search. */
export const searchEpisodeRow: RowPreset = {
  Card: SearchEpisodeCard,
  pitchRem: stillRem + cardGapRem,
  heightRem: 19.5,
};
