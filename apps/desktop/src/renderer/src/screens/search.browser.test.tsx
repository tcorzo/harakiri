import type { SearchHits } from "@harakiri/jellyfin";
import type { BaseItemDto } from "@harakiri/jellyfin/generated";
import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import type { RegisteredRouter } from "@tanstack/react-router";
import { delay } from "es-toolkit";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { creditsQuery, rawItemQuery, searchQuery } from "../data/queries";
import type { SignedIn } from "../data/session";
import { shelfCardKey } from "../shelf/keys";
import { destinationKey, destinationPath } from "../stage/destinations";
import { dockFrame, dockFramesAfter, isAt } from "../test/dock";
import { expectPaths } from "../test/dpad";
import { idOf, rawFilm, rawPerson, rawSeries } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage } from "../test/stage";
import { focusFirst } from "../ui/focus";
import { keyCapKey } from "../ui/keyboard";
import { fieldKey, keyboardKey, restMs, rowIds } from "./search";

const person = rawPerson(1);
const personId = idOf(person);
const film1 = rawFilm(1);
const film2 = rawFilm(2);

const nothingFound: SearchHits = { shows: [], films: [], episodes: [], people: [] };

/** Two films and Person 1. */
const filmHits: SearchHits = {
  ...nothingFound,
  films: [film1, film2],
  people: [{ id: personId, name: "Person 1" }],
};

/** Seeds the server's answer to `term`: two films and Person 1, unless `hits` says otherwise. */
const seedFound = (
  queryClient: QueryClient,
  ctx: SignedIn,
  term: string,
  hits: SearchHits = filmHits
): void => {
  queryClient.setQueryData(searchQuery(ctx, term).queryKey, hits);
};

/** Person 1's credits: one show and one film. */
const credits: readonly BaseItemDto[] = [rawSeries(1), rawFilm(3)];

const seedCredits = (
  queryClient: QueryClient,
  ctx: SignedIn,
  items: readonly BaseItemDto[] = credits
): void => {
  queryClient.setQueryData(creditsQuery(ctx, personId).queryKey, [...items]);
};

const searchAt = (query: string): string => `${destinationPath.search}${query}`;

const field = () => page.getByRole("textbox", { name: "Title, episode or name" });
const row = (name: string) => page.getByRole("region", { name, exact: true });

/** Search's part of the location. The route leaves a dropped `person` as a key set to undefined. */
const searchOf = (router: RegisteredRouter) => {
  const { search } = router.state.location;

  return { q: search.q, person: search.person };
};

/** Past the time typing must rest before Jellyfin is asked. */
const rest = async (): Promise<void> => {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the DOM lib
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 2 * restMs);
  });
};

describe("Search", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("shows the results for what is typed, and typing replaces the location", async () => {
    const { router, requests } = await renderStage({
      at: destinationPath.search,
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
      at: searchAt("?q=film"),
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
      },
    });

    await expect.element(row("Movies")).toBeVisible();

    const firstFilm = shelfCardKey(rowIds.films, idOf(film1));
    const plate = shelfCardKey(rowIds.people, personId);

    await expectPaths([
      { from: fieldKey, press: ["up"], lands: destinationKey("search") },
      { from: firstFilm, press: ["up"], lands: destinationKey("search") },
      { from: plate, press: ["down"], lands: plate },
      { from: keyCapKey(keyboardKey, 0, 9), press: ["right"], lands: firstFilm },
    ]);
  });

  it("shows a person's credits in place of the results, and Back returns to the name", async () => {
    const { router, requests } = await renderStage({
      at: searchAt("?q=film"),
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
        seedCredits(queryClient, ctx);
      },
    });

    const { length } = router.history;
    const plate = shelfCardKey(rowIds.people, personId);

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
      .toBe(shelfCardKey(rowIds.personShows, idOf(credits[0] ?? {})));

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => searchOf(router)).toStrictEqual({ q: "film", person: undefined });
    await expect.element(row("Movies").getByRole("button", { name: "Film 1" })).toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe(plate);
    expect(requests).toStrictEqual([]);
  });

  it("names a person from the server when the results do not hold them", async () => {
    const { requests } = await renderStage({
      at: searchAt(`?person=${personId}`),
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

  it("says so when a person has no credits in the library", async () => {
    await renderStage({
      at: searchAt(`?q=film&person=${personId}`),
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
        seedCredits(queryClient, ctx, []);
      },
    });

    await expect.element(page.getByText("Nothing in the library with Person 1.")).toBeVisible();
    await expect.element(row("Movies")).not.toBeInTheDocument();
  });

  it("reads accents, Japanese and spaces back from the location", async () => {
    const { requests } = await renderStage({
      at: searchAt("?q=caf%C3%A9%20%E6%98%A0%E7%94%BB"),
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "café 映画");
      },
    });

    await expect.element(field()).toHaveValue("café 映画");
    await expect.element(row("Movies").getByRole("button", { name: "Film 1" })).toBeVisible();
    expect(requests).toStrictEqual([]);
  });

  it("writes typed accents, Japanese and digits into the location as they were typed", async () => {
    const { router } = await renderStage({ at: destinationPath.search });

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
  });

  it("fades the keyboard's highlight where it stands as focus leaves for the results, and back", async () => {
    await renderStage({
      at: searchAt("?q=film"),
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
      },
    });
    await expect.element(row("Movies").getByRole("button", { name: "Film 1" })).toBeVisible();
    const keys = document.querySelector('[data-dock="keys"]');

    if (keys === null) {
      throw new Error("no keyboard Dock");
    }

    // The last key of the second line, "p": Right from it leaves the board for the results.
    const edge = keyCapKey(keyboardKey, 1, 9);
    await expect.poll(() => focusFirst(edge)).toBe(true);
    await delay(400);
    const onEdge = dockFrame(keys);

    const leaving = await dockFramesAfter(
      keys,
      async () => {
        await userEvent.keyboard("{ArrowRight}");
      },
      300
    );

    // Gone to the results: the highlight never moved, and it faded out.
    expect({
      left: getCurrentFocusKey() !== edge,
      moved: leaving.filter((frame) => !isAt(frame, onEdge)),
      last: leaving.at(-1)?.opacity,
    }).toStrictEqual({ left: true, moved: [], last: 0 });

    const entering = await dockFramesAfter(
      keys,
      async () => {
        await userEvent.keyboard("{ArrowLeft}");
      },
      300
    );

    // Back on a key: the highlight showed only where it landed, and it is lit there.
    const onLanded = dockFrame(keys);
    expect({
      onKey: getCurrentFocusKey().startsWith(`${keyboardKey}-`),
      elsewhere: entering.filter((frame) => frame.opacity > 0 && !isAt(frame, onLanded)),
      lit: onLanded.opacity,
    }).toStrictEqual({ onKey: true, elsewhere: [], lit: 1 });
  });

  it("keeps every key typed faster than the location updates", async () => {
    const { router } = await renderStage({ at: destinationPath.search });
    // The d-pad's way into the field, as on the TV; a click could lose focus to the layout's floor.
    focusFirst(fieldKey);
    await expect.element(field()).toHaveFocus();

    await userEvent.keyboard("zz");

    await expect.element(field()).toHaveValue("zz");
    await expect.poll(() => router.state.location.search.q).toBe("zz");
  });

  it("asks nothing while the field is empty, and asks once typing rests", async () => {
    const { requests } = await renderStage({ at: searchAt("?q=") });

    await expect.element(page.getByText("Find a title")).toBeVisible();
    await expect
      .element(
        page.getByText(
          "Shows, movies, episodes and people. Original titles count, so a show can be found by its name in its own language."
        )
      )
      .toBeVisible();
    await rest();
    expect(requests).toStrictEqual([]);

    await userEvent.type(field(), "x");

    await expect.poll(() => requests.some((url) => url.includes("searchTerm=x"))).toBe(true);
  });

  it("says nothing matches only once the answer to exactly what is typed is in", async () => {
    await renderStage({
      at: destinationPath.search,
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "zz", nothingFound);
      },
    });

    await userEvent.fill(field(), "zz");
    await expect.element(field()).toHaveValue("zz");

    // Typing has not rested yet: no answer is in, so there is nothing to say.
    expect(page.getByText(/^Nothing in the library/u).query()).toBeNull();

    await expect.element(page.getByText("Nothing in the library matches “zz”.")).toBeVisible();
  });

  it("never shows the results of a term from before the field was cleared", async () => {
    const later = rawFilm(9);

    await renderStage({
      at: searchAt("?q=film"),
      seed: (queryClient, ctx) => {
        seedFound(queryClient, ctx, "film");
        seedFound(queryClient, ctx, "x", { ...nothingFound, films: [later] });
      },
    });

    await expect.element(row("Movies").getByRole("button", { name: "Film 1" })).toBeVisible();

    await userEvent.fill(field(), "");
    await expect.element(row("Movies")).not.toBeInTheDocument();
    await rest();

    await userEvent.type(field(), "x");
    await expect.element(field()).toHaveValue("x");

    // Before "x" has rested, and while it is asked, the rows on screen are no other term's.
    expect(page.getByRole("button", { name: "Film 1" }).query()).toBeNull();

    await expect.element(row("Movies").getByRole("button", { name: "Film 9" })).toBeVisible();
    expect(page.getByRole("button", { name: "Film 1" }).query()).toBeNull();
  });
});
