import { omit } from "es-toolkit";
import { useEffect, useEffectEvent, useState } from "react";
import { create } from "zustand";

import { focusFirst } from "../ui/focus";
import { playKey } from "./destinations";
import type { Destination } from "./destinations";

/**
 * The one owner of the focus a destination takes when you come back to it. The stage layout
 * records it as you leave a destination for anything (a title, a screening, Settings); switching
 * destination on the top line forgets the one you switch to, so it opens fresh.
 */
interface Returns {
  readonly to: Partial<Record<Destination, string>>;
  readonly leave: (from: Destination, focusKey: string) => void;
  readonly forget: (destination: Destination) => void;
}

export const useReturns = create<Returns>()((set) => ({
  // The app opens on Home with Play focused.
  to: { home: playKey },
  leave: (from, focusKey) => {
    set(({ to }) => ({ to: { ...to, [from]: focusKey } }));
  },
  forget: (destination) => {
    set(({ to }) => ({ to: omit(to, [destination]) }));
  },
}));

/** How long a key that is not mounted yet is waited for: a virtualized card, or late data. */
const waitMs = 1000;

/**
 * Focuses the first of `keys` to mount, trying each animation frame for up to a second; runs
 * `onGiveUp` when none did. Returns a cancel.
 */
export const focusWhenMounted = (keys: readonly string[], onGiveUp?: () => void): (() => void) => {
  const until = performance.now() + waitMs;
  let frame = 0;

  const attempt = (): void => {
    if (focusFirst(...keys)) {
      return;
    }

    if (performance.now() >= until) {
      onGiveUp?.();

      return;
    }

    frame = requestAnimationFrame(attempt);
  };

  attempt();

  return () => {
    cancelAnimationFrame(frame);
  };
};

/**
 * A destination's focus as it mounts: the key it was left on, or `fallback` when that key is gone
 * (a card that left its row). Returns the key it read, once, so a screen can mount a row scrolled
 * to it (`StackRow.startIndex`). A key that mounts late (a virtualized card, data still on its
 * way) is waited for. With nothing to return to, focus stays where it is, which is the top line
 * after a pick there. Call it in the screen's body: it runs once per mount.
 */
export const useArrival = (destination: Destination, fallback: string): string | undefined => {
  // oxlint-disable-next-line react/hook-use-state -- read once as the screen mounts, never set
  const [key] = useState(() => useReturns.getState().to[destination]);

  const arrive = useEffectEvent(() =>
    key === undefined ? undefined : focusWhenMounted([key, fallback])
  );

  useEffect(() => arrive(), []);

  return key;
};
