import type { ServerUrl } from "@harakiri/jellyfin";
import type { ReactNode } from "react";
import { match } from "ts-pattern";

import type { Entry } from "../data/entry";
import { destinationKey, playKey } from "../stage/destinations";
import type { Destination } from "../stage/destinations";
import type { Move, MoveRule } from "../stage/moves";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";

/**
 * A title page's frame, a film's and a series' alike: the page landmark named by the title, its
 * backdrop under the deep ink field, and the column on the left safe edge that rests at the foot of
 * the screen. A sheet drawn in the column covers the whole page.
 */
export const TitleFrame = ({
  entry,
  server,
  children,
}: {
  readonly entry: Entry;
  readonly server: ServerUrl;
  readonly children: ReactNode;
}) => (
  <main aria-label={entry.title} className="absolute inset-0">
    <Backdrop url={entry.backdrop === null ? null : backdropUrl(server, entry.backdrop)} />
    <InkField deep />
    <div className="px-safe-x pb-safe-y absolute inset-0 flex flex-col justify-end gap-10 pt-[calc(var(--spacing-safe-y)+5.5rem)]">
      {children}
    </div>
  </main>
);

/**
 * Play stands alone on its line: sideways stays, and Up returns to the destination the page opened
 * over. Down is each page's own; every other key is left to the page.
 */
export const playStandsAlone: MoveRule<Destination> = (direction, key, from) =>
  key === playKey
    ? match(direction)
        .returnType<Move>()
        .with("up", () => [destinationKey(from)])
        .with("left", "right", () => "stay")
        .with("down", () => null)
        .exhaustive()
    : null;
