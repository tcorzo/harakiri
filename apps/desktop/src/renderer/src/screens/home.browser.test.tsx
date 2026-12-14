import type { BaseItemDto } from "@harakiri/jellyfin/generated";
import { doesFocusableExist, getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import { noop } from "es-toolkit";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import type { HarakiriBridge, LauncherStatus, PlayerEvent } from "../../../shared/bridge";
import {
  continueWatchingQuery,
  featuredQuery,
  filmsQuery,
  rawItemQuery,
  recentQuery,
  showsQuery,
} from "../data/queries";
import { signedIn } from "../data/session";
import type { SignedIn } from "../data/session";
import { launcherAddKey } from "../launcher/launcher-card";
import { launcherStatusQuery } from "../launcher/queries";
import { shelfCardKey } from "../shelf/keys";
import {
  destinationKey,
  destinationPath,
  detailsKey,
  playKey,
  settingsKey,
} from "../stage/destinations";
import { expectPaths } from "../test/dpad";
import { idOf, rawFilm, rawSeries } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage, stageBridge, stageSession, titleAt } from "../test/stage";
import { focusFirst } from "../ui/focus";
import { rootRem } from "../ui/marks";
import { carouselHoldMs, carouselSettleMs } from "./carousel";
import { subtitlesKey } from "./film";
import { carouselBarKey, carouselFilmKey, homeLayout, homeRowIds } from "./home";

const range = (from: number, count: number): number[] =>
  Array.from({ length: count }, (_, at) => from + at);

const pictured = { backdrop: true, logo: true } as const;

interface Library {
  readonly featured: readonly BaseItemDto[];
  readonly resume: readonly BaseItemDto[];
  readonly recent: readonly BaseItemDto[];
  readonly shows: readonly BaseItemDto[];
  readonly films: readonly BaseItemDto[];
  readonly launcher?: LauncherStatus;
}

// A quarter of the way into its 72_000_000_000 ticks.
const onStage = rawFilm(1, { ...pictured, resume: 0.25 });
const firstResume = rawFilm(11, { resume: 0.5 });
const secondResume = rawFilm(12, { resume: 0.3 });
const firstRecent = rawFilm(21);
const firstShow = rawSeries(1);
const firstFilm = rawFilm(31);

const library: Library = {
  featured: [onStage, rawFilm(2, pictured), rawFilm(3, pictured)],
  resume: [firstResume, secondResume],
  recent: [firstRecent, ...range(22, 3).map((n) => rawFilm(n))],
  shows: [firstShow, ...range(2, 3).map((n) => rawSeries(n))],
  films: [firstFilm, ...range(32, 3).map((n) => rawFilm(n))],
};

const empty: Library = { featured: [], resume: [], recent: [], shows: [], films: [] };

/** Seeds every query Home reads, and the title pages the test opens. */
const seedHome =
  ({ featured, resume, recent, shows, films, launcher }: Library) =>
  (queryClient: QueryClient, ctx: SignedIn): void => {
    queryClient.setQueryData(featuredQuery(ctx).queryKey, [...featured]);
    queryClient.setQueryData(continueWatchingQuery(ctx).queryKey, [...resume]);
    queryClient.setQueryData(recentQuery(ctx).queryKey, [...recent]);
    queryClient.setQueryData(showsQuery(ctx).queryKey, [...shows]);
    queryClient.setQueryData(filmsQuery(ctx).queryKey, [...films]);
    queryClient.setQueryData(launcherStatusQuery.queryKey, launcher ?? { state: "unavailable" });

    for (const item of [...featured, ...resume, ...recent, ...films]) {
      queryClient.setQueryData(rawItemQuery(ctx, idOf(item)).queryKey, item);
    }
  };

const resumeCard = (item: BaseItemDto): string => shelfCardKey(homeRowIds.resume, idOf(item));
const recentCard = (item: BaseItemDto): string => shelfCardKey(homeRowIds.recent, idOf(item));
const showCard = (item: BaseItemDto): string => shelfCardKey(homeRowIds.shows, idOf(item));
const filmCard = (item: BaseItemDto): string => shelfCardKey(homeRowIds.films, idOf(item));

const rowNames = (): (string | null)[] =>
  page
    .getByRole("main", { name: "Library" })
    .getByRole("region")
    .elements()
    .map((region) => region.getAttribute("aria-label"));

/** Whether the focused element sits wholly inside the viewport. */
const onScreen = (): boolean => {
  const { top, bottom } = document.activeElement?.getBoundingClientRect() ?? {
    top: -1,
    bottom: -1,
  };

  return top >= 0 && bottom <= window.innerHeight;
};

const settle = async (ms: number): Promise<void> => {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the DOM lib
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
};

/** A player that plays at once and hands its events to `listeners`. */
const listeningPlayer = (
  listeners: ((event: PlayerEvent) => void)[]
): HarakiriBridge["player"] => ({
  ...stageBridge.player,
  prepare: async () =>
    await Promise.resolve({ facts: [], downgrades: [], transcodeReasons: [], unreadable: false }),
  play: async () => {
    await Promise.resolve();
  },
  stop: async () => {
    await Promise.resolve();
  },
  onEvent: (listener) => {
    listeners.push(listener);

    return noop;
  },
});

/** The owner stops the screening halfway through. */
const stopScreening = (
  listeners: readonly ((event: PlayerEvent) => void)[],
  itemId: string
): void => {
  for (const listener of listeners) {
    listener({
      phase: "stopped",
      itemId,
      positionTicks: 36_000_000_000,
      facts: [],
      downgrades: [],
      transcodeReasons: [],
      unreadable: false,
    });
  }
};

describe("Home", () => {
  beforeEach(() => {
    localStorage.clear();
    startSpatial();
  });

  afterEach(() => {
    stopSpatial();
    localStorage.clear();
  });

  it("sets the carousel over the four rows, in order", async () => {
    const { requests } = await renderStage({ at: destinationPath.home, seed: seedHome(library) });

    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await expect.element(page.getByRole("region", { name: "Movies" })).toBeInTheDocument();

    expect(rowNames()).toStrictEqual([
      "Tonight's screening",
      "Continue Watching",
      "Recently Added",
      "Shows",
      "Movies",
    ]);
    expect(requests).toStrictEqual([]);
  });

  it("walks the d-pad from the carousel to the rows and the top line", async () => {
    await renderStage({ at: destinationPath.home, seed: seedHome(library) });

    await expectPaths([
      { from: playKey, press: ["up"], lands: destinationKey("search") },
      { from: detailsKey, press: ["up"], lands: destinationKey("shows") },
      { from: destinationKey("home"), press: ["down"], lands: playKey },
      { from: settingsKey, press: ["down"], lands: playKey },
      // The e2e's way into Settings.
      { from: destinationKey("search"), press: ["right"], lands: destinationKey("shows") },
      { from: destinationKey("shows"), press: ["right"], lands: settingsKey },
      { from: playKey, press: ["left"], lands: playKey },
      { from: detailsKey, press: ["right"], lands: detailsKey },
      { from: playKey, press: ["down"], lands: carouselFilmKey(0) },
      { from: carouselFilmKey(0), press: ["down"], lands: resumeCard(firstResume) },
      { from: resumeCard(firstResume), press: ["up"], lands: carouselFilmKey(0) },
      { from: carouselFilmKey(0), press: ["up"], lands: playKey },
    ]);
  });

  it("plays the film on stage from its resume point, with the title page after it", async () => {
    const { router } = await renderStage({ at: destinationPath.home, seed: seedHome(library) });

    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${idOf(onStage)}`);
    expect(router.state.location.search).toMatchObject({
      start: 18_000_000_000,
      titleOver: "home",
    });
  });

  it("leaves the screening for the title page, and one Back from it lands on Home", async () => {
    const listeners: ((event: PlayerEvent) => void)[] = [];

    const { router } = await renderStage({
      at: destinationPath.home,
      seed: seedHome(library),
      bridge: { player: listeningPlayer(listeners) },
    });

    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${idOf(onStage)}`);
    await expect.poll(() => listeners.length).toBe(1);
    stopScreening(listeners, idOf(onStage));

    await expect.poll(() => router.state.location.pathname).toBe(titleAt(idOf(onStage)));
    expect({ ...router.state.location.search }).toStrictEqual({ from: "home" });
    await expect
      .element(page.getByRole("button", { name: "Home" }))
      .toHaveAttribute("aria-current", "page");

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.home);
  });

  it("opens the title page after a screening on Play, not where an earlier visit left it", async () => {
    const listeners: ((event: PlayerEvent) => void)[] = [];

    // On stage, with a file whose subtitles the page offers.
    const filed = { ...onStage, MediaSources: [{ MediaStreams: [] }] };

    const { router } = await renderStage({
      at: destinationPath.home,
      seed: seedHome({ ...library, featured: [filed, ...library.featured.slice(1)] }),
      bridge: { player: listeningPlayer(listeners) },
    });

    await expect.poll(() => focusFirst(detailsKey)).toBe(true);
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => router.state.location.pathname).toBe(titleAt(idOf(onStage)));
    await expect.poll(() => focusFirst(subtitlesKey)).toBe(true);
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.home);

    await expect.poll(() => focusFirst(playKey)).toBe(true);
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${idOf(onStage)}`);
    await expect.poll(() => listeners.length).toBe(1);
    stopScreening(listeners, idOf(onStage));

    await expect.poll(() => router.state.location.pathname).toBe(titleAt(idOf(onStage)));
    await expect.element(page.getByRole("button", { name: /^Subtitles/u })).toBeVisible();
    // Past the page's arrival, which waits for its key a frame at a time.
    await settle(300);
    expect(getCurrentFocusKey()).toBe(playKey);
  });

  it(
    "ignores Details pressed just as the next film takes the stage, then opens that film",
    { timeout: carouselHoldMs + 10_000 },
    async () => {
      const { router } = await renderStage({ at: destinationPath.home, seed: seedHome(library) });

      await expect.poll(() => focusFirst(detailsKey)).toBe(true);
      // The next film takes the stage on its own once the first has held it.
      await expect
        .element(page.getByRole("button", { name: "Details for Film 2" }), {
          timeout: carouselHoldMs + 2000,
        })
        .toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await settle(200);

      expect(router.state.location.pathname).toBe(destinationPath.home);

      await settle(carouselSettleMs);
      await userEvent.keyboard("{Enter}");

      await expect.poll(() => router.state.location.pathname).toBe(titleAt(idOf(rawFilm(2))));
    }
  );

  it("lands on Play when the card a title was opened from has left its row", async () => {
    const { router, queryClient } = await renderStage({
      at: destinationPath.home,
      seed: seedHome(library),
    });

    await expect.poll(() => focusFirst(resumeCard(secondResume))).toBe(true);
    await expect.poll(getCurrentFocusKey).toBe(resumeCard(secondResume));
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => router.state.location.pathname).toBe(titleAt(idOf(secondResume)));

    // Played to the end while its page was open: it leaves Continue Watching.
    queryClient.setQueryData(continueWatchingQuery(signedIn(stageSession)).queryKey, [firstResume]);
    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.home);
    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await expectPaths([{ from: playKey, press: ["down"], lands: carouselFilmKey(0) }]);
  });

  it("returns to a card deep in a long row", async () => {
    // Card 30 of 40, which the row does not mount until it slides there.
    const films = range(101, 40).map((n) => rawFilm(n));
    const deep = rawFilm(130);

    const { router } = await renderStage({
      at: destinationPath.home,
      seed: seedHome({ ...library, films }),
    });

    await expectPaths([
      {
        from: filmCard(rawFilm(101)),
        press: Array.from({ length: 29 }, () => "right" as const),
        lands: filmCard(deep),
      },
    ]);
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => router.state.location.pathname).toBe(titleAt(idOf(deep)));
    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.home);
    await expect.poll(getCurrentFocusKey).toBe(filmCard(deep));
  });

  it("shows a single film with no bar, and leaves out an empty Continue Watching", async () => {
    await renderStage({
      at: destinationPath.home,
      seed: seedHome({ ...library, featured: library.featured.slice(0, 1), resume: [] }),
    });

    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await expect.element(page.getByRole("region", { name: "Movies" })).toBeInTheDocument();

    expect(doesFocusableExist(carouselBarKey)).toBe(false);
    expect(rowNames()).not.toContain("Continue Watching");
    await expectPaths([{ from: playKey, press: ["down"], lands: recentCard(firstRecent) }]);
  });

  it("sets the rows with no film for the stage, and the crane leads down into them", async () => {
    await renderStage({
      at: destinationPath.home,
      seed: seedHome({ ...empty, shows: library.shows }),
    });

    await expect.element(page.getByRole("region", { name: "Shows" })).toBeInTheDocument();
    expect(rowNames()).toStrictEqual(["Shows"]);

    await expect.poll(getCurrentFocusKey).toBe(destinationKey("home"));
    await expectPaths([
      { from: destinationKey("home"), press: ["down"], lands: showCard(firstShow) },
    ]);
  });

  it("keeps the focused card on screen while a held d-pad moves faster than the glide", async () => {
    await renderStage({ at: destinationPath.home, seed: seedHome(library) });
    await expect.poll(getCurrentFocusKey).toBe(playKey);
    // The hold enters the first row, and the next repeat follows 120 ms later, mid-glide.
    focusFirst(resumeCard(firstResume));
    await settle(120);

    const seen: { key: string; onScreen: boolean }[] = [];

    // A held d-pad repeats a row every 120 ms (packages/input's gamepad timing).
    for (const _ of range(0, 3)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each repeat lands before the next
      await userEvent.keyboard("{ArrowDown}");
      // Read at once: the rows must have moved by the time focus has.
      seen.push({ key: getCurrentFocusKey(), onScreen: onScreen() });
      // oxlint-disable-next-line eslint/no-await-in-loop -- as above
      await settle(120);
    }

    expect(seen).toStrictEqual([
      { key: recentCard(firstRecent), onScreen: true },
      { key: showCard(firstShow), onScreen: true },
      { key: filmCard(firstFilm), onScreen: true },
    ]);
  });

  it("keeps the row focus is in active when Continue Watching arrives above it", async () => {
    const { queryClient } = await renderStage({
      at: destinationPath.home,
      seed: seedHome({ ...library, resume: [] }),
    });

    const movies = page.getByRole("region", { name: "Movies" });
    const top = (): number => movies.element().getBoundingClientRect().top;
    const anchor = homeLayout.anchorRem * rootRem();

    await expect.poll(() => focusFirst(filmCard(firstFilm))).toBe(true);
    await expect.poll(top).toBeCloseTo(anchor, 0);

    queryClient.setQueryData(continueWatchingQuery(signedIn(stageSession)).queryKey, [
      firstResume,
      secondResume,
    ]);

    await expect
      .element(page.getByRole("region", { name: "Continue Watching" }))
      .toBeInTheDocument();
    // Long enough for a slide to another row to finish.
    await settle(homeLayout.slideMs + 300);

    expect(top()).toBeCloseTo(anchor, 0);
    expect(getCurrentFocusKey()).toBe(filmCard(firstFilm));
    await expect
      .element(movies.getByRole("button", { name: "Film 31" }))
      .toHaveAttribute("data-af-lit");
  });

  it("gives the launcher card focus before Play, and Play once it is answered", async () => {
    await renderStage({
      at: destinationPath.home,
      seed: seedHome({
        ...library,
        launcher: {
          state: "offered",
          name: "Launcher",
          launchHint: "Start it from the launcher.",
          retryHint: "Try again.",
        },
      }),
    });

    await expect.poll(getCurrentFocusKey).toBe(launcherAddKey);
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(getCurrentFocusKey).toBe("launcher-not-now");
    await userEvent.keyboard("{Enter}");

    await expect.poll(getCurrentFocusKey).toBe(playKey);
  });
});
