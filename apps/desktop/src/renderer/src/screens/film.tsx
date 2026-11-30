import type { ItemId } from "@harakiri/jellyfin";

/** A film's page. A stub until Task 8 builds it. */
export const FilmStage = ({ id }: { readonly id: ItemId }) => (
  <main
    aria-label="Film"
    data-id={id}
    className="px-safe-x absolute inset-0 pt-[calc(var(--spacing-safe-y)+8rem)]"
  >
    <h1 className="text-title text-paper-dim">Film</h1>
  </main>
);
