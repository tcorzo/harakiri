import type { BaseItemDto } from "@harakiri/jellyfin/generated";
import { doesFocusableExist, getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import type { LauncherStatus } from "../../../shared/bridge";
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
import { launcherStatusQuery } from "../launcher/queries";
import { shelfCardKey } from "../shelf/keys";
import { expectPaths } from "../test/dpad";
import { idOf, rawFilm, rawSeries } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage, stageSession } from "../test/stage";
import { focusFirst } from "../ui/focus";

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

const library: Library = {
  featured: [onStage, rawFilm(2, pictured), rawFilm(3, pictured)],
  resume: [firstResume, secondResume],
  recent: [firstRecent, ...range(22, 3).map((n) => rawFilm(n))],
  shows: range(1, 4).map((n) => rawSeries(n)),
  films: range(31, 4).map((n) => rawFilm(n)),
};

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

const resumeCard = (item: BaseItemDto): string => shelfCardKey("home-resume", idOf(item));
const recentCard = (item: BaseItemDto): string => shelfCardKey("home-recent", idOf(item));
const filmCard = (item: BaseItemDto): string => shelfCardKey("home-films", idOf(item));

const rowNames = (): (string | null)[] =>
  page
    .getByRole("main", { name: "Library" })
    .getByRole("region")
    .elements()
    .map((region) => region.getAttribute("aria-label"));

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
    const { requests } = await renderStage({ at: "/next/library", seed: seedHome(library) });

    await expect.poll(getCurrentFocusKey).toBe("a-play");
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
    await renderStage({ at: "/next/library", seed: seedHome(library) });

    await expectPaths([
      { from: "a-play", press: ["up"], lands: "a-dest-search" },
      { from: "a-details", press: ["up"], lands: "a-dest-shows" },
      { from: "a-dest-home", press: ["down"], lands: "a-play" },
      { from: "a-settings", press: ["down"], lands: "a-play" },
      { from: "a-play", press: ["left"], lands: "a-play" },
      { from: "a-details", press: ["right"], lands: "a-details" },
      { from: "a-play", press: ["down"], lands: "a-hero-0" },
      { from: "a-hero-0", press: ["down"], lands: resumeCard(firstResume) },
      { from: resumeCard(firstResume), press: ["up"], lands: "a-hero-0" },
      { from: "a-hero-0", press: ["up"], lands: "a-play" },
    ]);
  });

  it("plays the film on stage from its resume point, with the title page after it", async () => {
    const { router } = await renderStage({ at: "/next/library", seed: seedHome(library) });

    await expect.poll(getCurrentFocusKey).toBe("a-play");
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${idOf(onStage)}`);
    expect(router.state.location.search).toMatchObject({ start: 18_000_000_000, after: "title" });
  });

  it("lands on Play when the card a title was opened from has left its row", async () => {
    const { router, queryClient } = await renderStage({
      at: "/next/library",
      seed: seedHome(library),
    });

    await expect.poll(() => focusFirst(resumeCard(secondResume))).toBe(true);
    await expect.poll(getCurrentFocusKey).toBe(resumeCard(secondResume));
    await userEvent.keyboard("{Enter}");
    await expect
      .poll(() => router.state.location.pathname)
      .toBe(`/next/title/${idOf(secondResume)}`);

    // Played to the end while its page was open: it leaves Continue Watching.
    queryClient.setQueryData(continueWatchingQuery(signedIn(stageSession)).queryKey, [firstResume]);
    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe("/next/library");
    await expect.poll(getCurrentFocusKey).toBe("a-play");
    await expectPaths([{ from: "a-play", press: ["down"], lands: "a-hero-0" }]);
  });

  it("returns to a card deep in a long row", async () => {
    // Card 30 of 40, which the row does not mount until it slides there.
    const films = range(101, 40).map((n) => rawFilm(n));
    const deep = rawFilm(130);

    const { router } = await renderStage({
      at: "/next/library",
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
    await expect.poll(() => router.state.location.pathname).toBe(`/next/title/${idOf(deep)}`);
    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe("/next/library");
    await expect.poll(getCurrentFocusKey).toBe(filmCard(deep));
  });

  it("shows a single film with no bar, and leaves out an empty Continue Watching", async () => {
    await renderStage({
      at: "/next/library",
      seed: seedHome({ ...library, featured: library.featured.slice(0, 1), resume: [] }),
    });

    await expect.poll(getCurrentFocusKey).toBe("a-play");
    await expect.element(page.getByRole("region", { name: "Movies" })).toBeInTheDocument();

    expect(doesFocusableExist("a-hero-bar")).toBe(false);
    expect(rowNames()).not.toContain("Continue Watching");
    await expectPaths([{ from: "a-play", press: ["down"], lands: recentCard(firstRecent) }]);
  });

  it("gives the launcher card focus before Play, and Play once it is answered", async () => {
    await renderStage({
      at: "/next/library",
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

    await expect.poll(getCurrentFocusKey).toBe("launcher-add");
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(getCurrentFocusKey).toBe("launcher-not-now");
    await userEvent.keyboard("{Enter}");

    await expect.poll(getCurrentFocusKey).toBe("a-play");
  });
});
