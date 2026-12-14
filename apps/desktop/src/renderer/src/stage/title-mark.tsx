import type { ServerUrl } from "@harakiri/jellyfin";

import { imageUrl } from "../data/entry";
import type { Entry, ImageRef } from "../data/entry";

/** The title logo's URL, sized for the stage (larger while the carousel holds it) or for a page. */
const titleLogoUrl = (server: ServerUrl, logo: ImageRef, staged: boolean): string =>
  imageUrl(
    server,
    logo,
    (staged ? 0.43 : 0.33) * window.innerWidth * (window.devicePixelRatio || 1)
  );

/**
 * How large the title is set:
 * - `carousel`: Home while the carousel holds a film, centred and largest.
 * - `page`: a film's page.
 * - `compact`: Home over its rows, and a series' page.
 * - `slim`: over a grid, where the title follows focus: one fixed line, so nothing under it moves.
 */
export type TitleMarkSize = "carousel" | "page" | "compact" | "slim";

interface Look {
  /** The logo is fetched at the carousel's larger width. */
  readonly staged: boolean;
  readonly frame: string;
  readonly logo: string;
  /** The name in type, where the library has no logo. */
  readonly name: string;
}

const looks: Record<TitleMarkSize, Look> = {
  carousel: {
    staged: true,
    frame: "m-0",
    logo: "object-bottom max-h-[17rem] max-w-[43vw]",
    name: "max-w-[60vw] text-[7.15rem]/[0.94]",
  },
  page: {
    staged: false,
    frame: "m-0",
    logo: "object-left-bottom max-w-[33vw] max-h-[13rem]",
    name: "max-w-[38vw] text-marquee",
  },
  compact: {
    staged: false,
    frame: "m-0",
    logo: "object-left-bottom max-w-[33vw] max-h-[8rem]",
    name: "max-w-[38vw] text-title",
  },
  slim: {
    staged: false,
    frame: "m-0 flex h-[5.5rem] items-end",
    logo: "object-left-bottom max-w-[33vw] max-h-[5.5rem]",
    name: "text-title line-clamp-1 max-w-[70vw]",
  },
};

/**
 * The title as the programme sets it: the film's own logo, or its name in type where the library
 * has no logo. The one place that chooses (`title-logo.test.ts`).
 */
export const TitleMark = ({
  entry,
  server,
  size,
}: {
  readonly entry: Entry;
  readonly server: ServerUrl;
  readonly size: TitleMarkSize;
}) => {
  const look = looks[size];
  const name = entry.kind === "Episode" && entry.series !== null ? entry.series.name : entry.title;

  if (entry.logo !== null) {
    return (
      <h1 className={look.frame}>
        <img
          alt={name}
          src={titleLogoUrl(server, entry.logo, look.staged)}
          className={`block w-auto object-contain drop-shadow-[0_0.25rem_1.5rem_var(--color-shade)] ${look.logo}`}
        />
      </h1>
    );
  }

  // Slim holds one line in its fixed frame; the others balance the name over as many as it takes.
  if (size === "slim") {
    return (
      <h1 className={look.frame}>
        <span className={`stage-display ${look.name}`}>{name}</span>
      </h1>
    );
  }

  return <h1 className={`stage-display ${look.frame} text-balance ${look.name}`}>{name}</h1>;
};
