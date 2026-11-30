import type { ItemId } from "@harakiri/jellyfin";

/** A series' page; `episode` is the episode it opens on. A stub until Task 9 builds it. */
export const SeriesStage = ({
  id,
  episode,
}: {
  readonly id: ItemId;
  readonly episode: ItemId | undefined;
}) => (
  <main
    aria-label="Series"
    data-id={id}
    data-episode={episode}
    className="px-safe-x absolute inset-0 pt-[calc(var(--spacing-safe-y)+8rem)]"
  >
    <h1 className="text-title text-paper-dim">Series</h1>
  </main>
);
