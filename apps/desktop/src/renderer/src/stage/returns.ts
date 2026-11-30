import type { ItemId } from "@harakiri/jellyfin";
import { omit } from "es-toolkit";
import { useEffect, useEffectEvent, useState } from "react";
import { create } from "zustand";

import { focusFirst } from "../ui/focus";
import { playKey } from "./destinations";
import type { Destination } from "./destinations";

/**
 * The one owner of the focus a screen takes when you come back to it. The stage layout records it
 * as you leave:
 * - a destination, for anything (a title, a screening, Settings). Switching destination on the
 *   top line forgets the one you switch to, so it opens fresh.
 * - a title page, for anything (a screening, Settings). Opening a title from a destination
 *   forgets it, so it opens fresh.
 *
 * It also keeps the film on Home's carousel, by id, so coming back resumes the same film even after
 * the shuffled featured list was refetched in another order.
 */
interface Returns {
  readonly to: Partial<Record<Destination, string>>;
  readonly titles: Partial<Record<ItemId, string>>;
  readonly hero: string | null;
  readonly leave: (from: Destination, focusKey: string) => void;
  readonly forget: (destination: Destination) => void;
  readonly leaveTitle: (id: ItemId, focusKey: string) => void;
  readonly forgetTitle: (id: ItemId) => void;
  readonly setHero: (id: string | null) => void;
}

export const useReturns = create<Returns>()((set) => ({
  // The app opens on Home with Play focused.
  to: { home: playKey },
  titles: {},
  hero: null,
  leave: (from, focusKey) => {
    set(({ to }) => ({ to: { ...to, [from]: focusKey } }));
  },
  forget: (destination) => {
    set(({ to }) => ({ to: omit(to, [destination]) }));
  },
  leaveTitle: (id, focusKey) => {
    set(({ titles }) => ({ titles: { ...titles, [id]: focusKey } }));
  },
  forgetTitle: (id) => {
    set(({ titles }) => ({ titles: omit(titles, [id]) }));
  },
  setHero: (hero) => {
    set({ hero });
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
 * to it (`RowStack`'s `openAt`). A key that mounts late (a virtualized card, data still on its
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

/**
 * A title page's focus as it mounts: the key it was left on, else `fallback`. Returns the key it
 * read, once, so the page can open on what holds it (a series' season, a row at its still). The
 * key is waited for as `useArrival` waits; when it never mounts, `onGiveUp` runs, which by default
 * focuses `fallback`. Call it in the page's body: it runs once per mount.
 */
export const useTitleArrival = (
  id: ItemId,
  fallback: string,
  onGiveUp?: () => void
): string | undefined => {
  // oxlint-disable-next-line react/hook-use-state -- read once as the page mounts, never set
  const [key] = useState(() => useReturns.getState().titles[id]);

  const arrive = useEffectEvent(() =>
    focusWhenMounted([key ?? fallback], () => {
      if (onGiveUp === undefined) {
        focusFirst(fallback);
      } else {
        onGiveUp();
      }
    })
  );

  useEffect(() => arrive(), []);

  return key;
};
