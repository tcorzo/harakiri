import type { ItemId } from "@harakiri/jellyfin";
import { omit } from "es-toolkit";
import { useEffect, useEffectEvent, useState } from "react";
import { create } from "zustand";

import { focusFirst } from "../ui/focus";
import { isTopLineKey, playKey } from "./destinations";
import type { Destination } from "./destinations";

/**
 * What the stage remembers between visits, for the session; signing out forgets it all
 * (`resetReturns`).
 * - `to`, the focus per destination. The stage layout writes it as you leave a destination, for
 *   anything (a title, a screening, Settings). Switching destination on the top line forgets the
 *   one you switch to, so it opens fresh.
 * - `titles`, the focus per title page. The stage layout writes it as you leave a title page, for
 *   anything. Opening a title from a destination forgets it, and so does a screening that replaces
 *   itself with its title page, so each opens fresh.
 * - `carouselFilm`, the film on Home's carousel, by id. Home's carousel writes it whenever its film
 *   changes, so coming back resumes the same film even after the list was refetched in another
 *   order.
 */
interface Returns {
  readonly to: Partial<Record<Destination, string>>;
  readonly titles: Partial<Record<ItemId, string>>;
  readonly carouselFilm: ItemId | null;
  readonly leave: (from: Destination, focusKey: string) => void;
  readonly forget: (destination: Destination) => void;
  readonly leaveTitle: (id: ItemId, focusKey: string) => void;
  readonly forgetTitle: (id: ItemId) => void;
  readonly setCarouselFilm: (id: ItemId | null) => void;
}

export const useReturns = create<Returns>()((set) => ({
  // The app opens on Home with Play focused.
  to: { home: playKey },
  titles: {},
  carouselFilm: null,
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
  setCarouselFilm: (carouselFilm) => {
    set({ carouselFilm });
  },
}));

/** Forgets everything the stage remembers, as the app first opens. */
export const resetReturns = (): void => {
  useReturns.setState(useReturns.getInitialState(), true);
};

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
 * Focuses `key` once it mounts, else `fallback`. The top line is drawn after the screen, so its keys
 * register after a screen's arrival runs, and a fallback that is already there would win; the top
 * line always mounts, so a key on it (the cog Settings was opened from, say) is waited for itself.
 */
const returnTo = (key: string, fallback: string): (() => void) =>
  isTopLineKey(key)
    ? focusWhenMounted([key], () => {
        focusFirst(fallback);
      })
    : focusWhenMounted([key, fallback]);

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

  const arrive = useEffectEvent(() => (key === undefined ? undefined : returnTo(key, fallback)));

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
