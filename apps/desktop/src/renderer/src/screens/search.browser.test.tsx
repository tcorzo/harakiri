import type { BaseItemDto } from "@harakiri/jellyfin/generated";
import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import type { RegisteredRouter } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { creditsQuery, rawItemQuery, searchQuery } from "../data/queries";
import type { SignedIn } from "../data/session";
import { shelfCardKey } from "../shelf/keys";
import { destinationKey, peopleRowId } from "../stage/destinations";
import { expectPaths } from "../test/dpad";
import { idOf, rawFilm, rawPerson, rawSeries } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage } from "../test/stage";
import { focusFirst } from "../ui/focus";

const person = rawPerson(1);
const personId = idOf(person);
const film1 = rawFilm(1);
const film2 = rawFilm(2);

/** Seeds the server's answer to `term`: two films and Person 1. */
const seedFound = (queryClient: QueryClient, ctx: SignedIn, term: string): void => {
  queryClient.setQueryData(searchQuery(ctx, term).queryKey, {
    shows: [],
    films: [film1, film2],
    episodes: [],
    people: [{ id: personId, name: "Person 1" }],
  });
};

/** Person 1's credits: one show and one film. */
const credits: readonly BaseItemDto[] = [rawSeries(1), rawFilm(3)];

const seedCredits = (queryClient: QueryClient, ctx: SignedIn): void => {
  queryClient.setQueryData(creditsQuery(ctx, personId).queryKey, [...credits]);
};

const field = () => page.getByRole("textbox", { name: "Title, episode or name" });
const row = (name: string) => page.getByRole("region", { name, exact: true });

/** Search's part of the location. The route leaves a dropped `person` as a key set to undefined. */
const searchOf = (router: RegisteredRouter) => {
  const { search } = router.state.location;

  return { q: search.q, person: search.person };
};

/** Longer than the 250 ms typing must rest before Jellyfin is asked. */
const restMs = 400;

const rest = async (): Promise<void> => {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the DOM lib
  await new Promise<void>((resolve) => {
    setTimeout(resolve, restMs);
  });
};

describe("Search", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("shows the results for what is typed, and typing replaces the location", async () => {
    const { router, requests } = await renderStage({
      at: "/next/search",
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
      },
    });

    const { length } = router.history;

    await userEvent.type(field(), "film");

    await expect.element(field()).toHaveValue("film");
    await expect.element(row("Movies").getByRole("button", { name: "Film 1" })).toBeVisible();
    await expect.element(row("Movies").getByRole("button", { name: "Film 2" })).toBeVisible();
    await expect.element(row("People").getByRole("button", { name: "Person 1" })).toBeVisible();
    expect(searchOf(router)).toStrictEqual({ q: "film", person: undefined });
    expect(router.history).toHaveLength(length);
    expect(requests).toStrictEqual([]);
  });

  it("walks the d-pad: up to Search, right off the keyboard, and the foot of the results", async () => {
    await renderStage({
      at: "/next/search?q=film",
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
      },
    });

    await expect.element(row("Movies")).toBeVisible();

    const firstFilm = shelfCardKey("found-films", idOf(film1));
    const plate = shelfCardKey(peopleRowId, personId);

    await expectPaths([
      { from: "a-search-field", press: ["up"], lands: destinationKey("search") },
      { from: firstFilm, press: ["up"], lands: destinationKey("search") },
      { from: plate, press: ["down"], lands: plate },
      { from: "a-kb-0-9", press: ["right"], lands: firstFilm },
    ]);
  });

  it("shows a person's credits in place of the results, and Back returns to the name", async () => {
    const { router, requests } = await renderStage({
      at: "/next/search?q=film",
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
        seedCredits(queryClient, ctx);
      },
    });

    const { length } = router.history;
    const plate = shelfCardKey(peopleRowId, personId);

    await expect.poll(() => focusFirst(plate)).toBe(true);
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => searchOf(router))
      .toStrictEqual({
        q: "film",
        person: personId,
      });
    expect(router.history).toHaveLength(length);
    await expect
      .element(row("Shows with Person 1").getByRole("button", { name: "Series 1" }))
      .toBeVisible();
    await expect
      .element(row("Movies with Person 1").getByRole("button", { name: "Film 3" }))
      .toBeVisible();
    await expect.element(row("Movies")).not.toBeInTheDocument();
    await expect
      .poll(getCurrentFocusKey)
      .toBe(shelfCardKey("person-shows", idOf(credits[0] ?? {})));

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => searchOf(router)).toStrictEqual({ q: "film", person: undefined });
    await expect.element(row("Movies").getByRole("button", { name: "Film 1" })).toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe(plate);
    expect(requests).toStrictEqual([]);
  });

  it("names a person from the server when the results do not hold them", async () => {
    const { requests } = await renderStage({
      at: `/next/search?person=${personId}`,
      seed: (queryClient, ctx) => {
        seedCredits(queryClient, ctx);
        queryClient.setQueryData(rawItemQuery(ctx, personId).queryKey, person);
      },
    });

    await expect
      .element(row("Movies with Person 1").getByRole("button", { name: "Film 3" }))
      .toBeVisible();
    await expect.element(row("Shows with Person 1")).toBeVisible();
    expect(requests).toStrictEqual([]);
  });

  it("reads accents, Japanese and spaces back from the location", async () => {
    const { requests } = await renderStage({
      at: "/next/search?q=caf%C3%A9%20%E6%98%A0%E7%94%BB",
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "café 映画");
      },
    });

    await expect.element(field()).toHaveValue("café 映画");
    await expect.element(row("Movies").getByRole("button", { name: "Film 1" })).toBeVisible();
    expect(requests).toStrictEqual([]);
  });

  it("writes typed accents, Japanese and digits into the location as they were typed", async () => {
    const { router } = await renderStage({ at: "/next/search" });

    for (const typed of ["café 映画", "1984"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each value settles before the next
      await userEvent.fill(field(), typed);
      // oxlint-disable-next-line eslint/no-await-in-loop -- as above
      await expect.poll(() => router.state.location.search.q).toBe(typed);

      // A reload parses the location's text again.
      const { href } = router.state.location;
      // oxlint-disable-next-line eslint/no-await-in-loop -- as above
      await router.navigate({ href, replace: true });

      expect(searchOf(router)).toStrictEqual({ q: typed, person: undefined });
    }

    expect(router.state.location.href).toBe("/next/search?q=%221984%22");
  });

  it("asks nothing while the field is empty, and asks once typing rests", async () => {
    const { requests } = await renderStage({ at: "/next/search?q=" });

    await expect.element(page.getByText("Find a title")).toBeVisible();
    await rest();
    expect(requests).toStrictEqual([]);

    await userEvent.type(field(), "x");

    await expect.poll(() => requests.some((url) => url.includes("searchTerm=x"))).toBe(true);
  });
});
