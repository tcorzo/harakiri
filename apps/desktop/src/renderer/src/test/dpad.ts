import type { Direction } from "@harakiri/input";
import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import { expect } from "vitest";
import { userEvent } from "vitest/browser";

import { focusFirst } from "../ui/focus";

export interface Path {
  /** The focus key the path starts on. */
  readonly from: string;
  readonly press: readonly Direction[];
  /** The focus key expected after the last press. */
  readonly lands: string;
}

const arrows: Readonly<Record<Direction, string>> = {
  up: "{ArrowUp}",
  down: "{ArrowDown}",
  left: "{ArrowLeft}",
  right: "{ArrowRight}",
};

const walk = async ({ from, press, lands }: Path): Promise<void> => {
  const route = `from ${from}, pressing ${press.join(", ")}`;

  try {
    await expect.poll(() => focusFirst(from)).toBe(true);
  } catch {
    throw new Error(`${route}: ${from} never mounted`);
  }

  /* oxlint-disable eslint/no-await-in-loop -- ordered key presses, each acting where the last landed */
  for (const direction of press) {
    await userEvent.keyboard(arrows[direction]);
  }
  /* oxlint-enable eslint/no-await-in-loop */

  try {
    await expect.poll(getCurrentFocusKey).toBe(lands);
  } catch {
    throw new Error(`${route}: expected ${lands}, landed on ${getCurrentFocusKey()}`);
  }
};

/**
 * Walks each path in turn through the input hub: focuses its start, presses its keys as arrow
 * keys, and checks the focus key it lands on. The screen under test must call `useInputHub()`.
 */
export const expectPaths = async (paths: readonly Path[]): Promise<void> => {
  /* oxlint-disable eslint/no-await-in-loop -- each path starts once the one before it has settled */
  for (const path of paths) {
    await walk(path);
  }
  /* oxlint-enable eslint/no-await-in-loop */
};
