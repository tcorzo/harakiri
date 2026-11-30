import type { ItemId } from "@harakiri/jellyfin";

/*
 * The shelf's focus keys, a2's own strings: a row is `a-row|<row>`, and a card in it is
 * `a-card|<row>|<id>`.
 */

const cardPrefix = "a-card|";

export const shelfRowKey = (row: string): string => `a-row|${row}`;

export const shelfCardKey = (row: string, id: ItemId): string => `${cardPrefix}${row}|${id}`;

export const isShelfCardKey = (key: string | null): boolean => key?.startsWith(cardPrefix) ?? false;
