import type { ItemId } from "@harakiri/jellyfin";

/*
 * The shelf's focus keys, the stage's own strings: a row is `a-row|<row>`, and a card in it is
 * `a-card|<row>|<id>`. The `a-` prefix on focus keys, like `af` on the focus attributes
 * (`ui/focus.css`), is the stage's focus namespace.
 */

const cardPrefix = "a-card|";

export const shelfRowKey = (row: string): string => `a-row|${row}`;

export const shelfCardKey = (row: string, id: ItemId): string => `${cardPrefix}${row}|${id}`;

export const isShelfCardKey = (key: string | null): boolean => key?.startsWith(cardPrefix) ?? false;

/** The row a card's key sits in, or null for any key that is not a shelf card's. */
export const shelfRowOfCard = (key: string | null): string | null => {
  if (key === null || !key.startsWith(cardPrefix)) {
    return null;
  }

  const rest = key.slice(cardPrefix.length);

  return rest.slice(0, rest.lastIndexOf("|"));
};
