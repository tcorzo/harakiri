import type { BaseItemDto } from "@harakiri/jellyfin/generated";
import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { continueWatchingQuery, filmsQuery, rawItemQuery, showsQuery } from "../data/queries";
import { signedIn } from "../data/session";
import type { SignedIn } from "../data/session";
import { shelfCardKey } from "../shelf/keys";
import { destinationKey, destinationPath } from "../stage/destinations";
import { expectPaths } from "../test/dpad";
import { idOf, rawFilm } from "../test/items";
import type { RawPlayable } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage, stageSession, titleAt } from "../test/stage";
import { focusFirst } from "../ui/focus";
import { shelfIds } from "./browse";
import { letterKey } from "./browse-grid";

/** A film the server files under `sortName`, which is also its name unless `name` says otherwise. */
const film = (n: number, sortName: string, options: RawPlayable, name = sortName) => ({
  ...rawFilm(n, options),
  Name: name,
  SortName: sortName,
});

/**
 * 30 films in the server's order, across #, A, B and F, and two of them started. The first A film
 * is named "Zed Film" but files under A: the grid takes the server's order and the sort name's
 * letter, never the name's.
 */
const titles: readonly string[] = [
  "1 Film",
  "2 Film",
  ...Array.from({ length: 8 }, (_, at) => `A Film ${at}`),
  ...Array.from({ length: 10 }, (_, at) => `B Film ${at}`),
  ...Array.from({ length: 10 }, (_, at) => `F Film ${at}`),
];

const started = new Set(["A Film 2", "F Film 3"]);

const library = (resumed: ReadonlySet<string> = started): BaseItemDto[] =>
  titles.map((title, at) =>
    film(
      at + 1,
      title,
      resumed.has(title) ? { resume: 0.4 } : {},
      title === "A Film 0" ? "Zed Film" : title
    )
  );

const films = library();

const filmNamed = (sortName: string): BaseItemDto => {
  const found = films.find((item) => item.SortName === sortName);

  if (found === undefined) {
    throw new Error(`no film files under ${sortName}`);
  }

  return found;
};

const allKey = (sortName: string): string =>
  shelfCardKey(shelfIds.movies.all, idOf(filmNamed(sortName)));

const startedKey = (sortName: string): string =>
  shelfCardKey(shelfIds.movies.started, idOf(filmNamed(sortName)));

const seedFilms = (queryClient: QueryClient, ctx: SignedIn): void => {
  queryClient.setQueryData(filmsQuery(ctx).queryKey, films);

  for (const item of films) {
    queryClient.setQueryData(rawItemQuery(ctx, idOf(item)).queryKey, item);
  }
};

const namesIn = (shelf: string): readonly (string | null)[] =>
  page
    .getByRole("region", { name: shelf, exact: true })
    .getByRole("button")
    .elements()
    .map((button) => button.getAttribute("aria-label"));

const rest = async (ms: number): Promise<void> => {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the DOM lib
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
};

const box = (name: string): DOMRect =>
  page.getByRole("button", { name, exact: true }).element().getBoundingClientRect();

describe("Movies and Shows", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("leads with the films in progress, then every film A to Z", async () => {
    const { requests } = await renderStage({ at: destinationPath.movies, seed: seedFilms });

    await expect
      .element(page.getByRole("region", { name: "In progress", exact: true }))
      .toBeVisible();
    expect(namesIn("In progress")).toStrictEqual(["A Film 2, started", "F Film 3, started"]);
    // The server's order, unsorted: Zed Film files under A, after the two figures.
    expect(namesIn("All movies")).toStrictEqual([
      "1 Film",
      "2 Film",
      "Zed Film",
      "A Film 1",
      "A Film 2, started",
      "A Film 3",
      "A Film 4",
    ]);
    await expect.element(page.getByRole("main", { name: "Movies" })).toBeInTheDocument();
    expect(requests).toStrictEqual([]);
  });

  it("sets no empty line under the lit title when the server has no overview", async () => {
    await renderStage({ at: destinationPath.movies, seed: seedFilms });

    const lit = page.getByRole("region", { name: "1 Film", exact: true });
    await expect.element(lit).toBeVisible();

    const lines = [...lit.element().querySelectorAll("p")];
    expect(lines.filter((line) => line.textContent === "")).toStrictEqual([]);
  });

  it("walks the grid and the rail with the d-pad", async () => {
    await renderStage({ at: destinationPath.movies, seed: seedFilms });

    await expectPaths([
      // Up from the grid's first line is Movies on the top line, and Down comes back to the grid.
      { from: startedKey("A Film 2"), press: ["up"], lands: destinationKey("movies") },
      { from: destinationKey("movies"), press: ["down"], lands: startedKey("A Film 2") },
      // Down a line at a time, to the first column of a line of F films, and Left into the rail.
      {
        from: allKey("1 Film"),
        press: ["down", "down", "down", "left"],
        lands: letterKey("F"),
      },
      // Right on a letter jumps to the first title filed under it.
      { from: letterKey("B"), press: ["right"], lands: allKey("B Film 0") },
      { from: letterKey("A"), press: ["right"], lands: allKey("A Film 0") },
      // The rail steps one letter at a time: a lit letter opens and moves the ones under it.
      { from: letterKey("#"), press: ["down"], lands: letterKey("A") },
      { from: letterKey("A"), press: ["down"], lands: letterKey("B") },
      { from: letterKey("B"), press: ["up"], lands: letterKey("A") },
      // C, D and E have no titles, so they take no focus.
      { from: letterKey("B"), press: ["down"], lands: letterKey("F") },
      { from: letterKey("F"), press: ["up"], lands: letterKey("B") },
    ]);

    await expect
      .element(page.getByRole("button", { name: "C, no titles" }))
      .toHaveAttribute("aria-disabled", "true");
  });

  it("steps the rail one letter at a time when the owner rests on each", async () => {
    await renderStage({ at: destinationPath.movies, seed: seedFilms });
    await expect.poll(() => focusFirst(letterKey("#"))).toBe(true);

    const seen: string[] = [];

    for (const press of ["{ArrowDown}", "{ArrowDown}", "{ArrowDown}", "{ArrowUp}"]) {
      // A resting owner: the lit letter has grown and its line has come to the horizon.
      // oxlint-disable-next-line eslint/no-await-in-loop -- each press acts where the last landed
      await rest(600);
      // oxlint-disable-next-line eslint/no-await-in-loop -- as above
      await userEvent.keyboard(press);
      seen.push(getCurrentFocusKey());
    }

    expect(seen).toStrictEqual([letterKey("A"), letterKey("B"), letterKey("F"), letterKey("B")]);
  });

  it("opens the rail into a square round the lit letter, and the letters under it make room", async () => {
    await renderStage({ at: destinationPath.movies, seed: seedFilms });

    await expect.poll(() => focusFirst(letterKey("A"))).toBe(true);
    await rest(600);

    const above = box("Jump to #");
    const lit = box("Jump to A");
    const under = box("Jump to B");

    // The column stays one stack: the square starts where the letter above ends, and B where it ends.
    expect({
      square: [lit.width, lit.height],
      fromAbove: lit.top - above.bottom,
      toUnder: under.top - lit.bottom,
      aboveStaysALetter: above.height < lit.height,
    }).toStrictEqual({
      square: [lit.width, lit.width],
      fromAbove: 0,
      toUnder: 0,
      aboveStaysALetter: true,
    });
  });

  // Card 25 of 30 is on the page's fifth line, card 30 on its sixth: past the lines a grid opened
  // at the top mounts, so only a grid that opens at the Return card's line can focus it.
  it.each([
    { card: 25, title: "F Film 4", press: ["right", "right", "right", "down", "down", "down"] },
    { card: 30, title: "F Film 9", press: ["right", "down", "down", "down", "down"] },
  ] as const)(
    "gives card $card its focus back after Back from its title",
    async ({ title, press }) => {
      const { router } = await renderStage({ at: destinationPath.movies, seed: seedFilms });

      const deep = allKey(title);

      await expectPaths([{ from: allKey("1 Film"), press, lands: deep }]);
      await userEvent.keyboard("{Enter}");

      await expect.poll(() => router.state.location.pathname).toBe(titleAt(idOf(filmNamed(title))));

      await userEvent.keyboard("{Escape}");

      await expect.poll(() => router.state.location.pathname).toBe(destinationPath.movies);
      await expect.poll(getCurrentFocusKey).toBe(deep);
    }
  );

  it("lands on the first card when the card a title opened from is gone", async () => {
    const { router, queryClient } = await renderStage({
      at: destinationPath.movies,
      seed: seedFilms,
    });

    await expect.poll(() => focusFirst(startedKey("F Film 3"))).toBe(true);
    await userEvent.keyboard("{Enter}");
    await expect
      .poll(() => router.state.location.pathname)
      .toBe(titleAt(idOf(filmNamed("F Film 3"))));

    // F Film 3 was played to the end while its page was open: it is no longer in progress.
    queryClient.setQueryData(
      filmsQuery(signedIn(stageSession)).queryKey,
      library(new Set(["A Film 2"]))
    );

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.movies);
    await expect.poll(getCurrentFocusKey).toBe(startedKey("A Film 2"));
    // The d-pad stays live.
    await expectPaths([{ from: getCurrentFocusKey(), press: ["down"], lands: allKey("1 Film") }]);
  });

  it("keeps focus on the top line when there are no shows", async () => {
    const { requests } = await renderStage({
      at: destinationPath.shows,
      seed: (queryClient, ctx) => {
        queryClient.setQueryData(showsQuery(ctx).queryKey, []);
        queryClient.setQueryData(continueWatchingQuery(ctx).queryKey, []);
      },
    });

    await expect.poll(getCurrentFocusKey).toBe(destinationKey("shows"));
    await expect.element(page.getByRole("main", { name: "Shows" })).toBeInTheDocument();
    await expectPaths([
      { from: destinationKey("shows"), press: ["down"], lands: destinationKey("shows") },
    ]);
    expect(requests).toStrictEqual([]);
  });
});
