import { ItemId } from "@harakiri/jellyfin";
import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import {
  continueWatchingQuery,
  featuredQuery,
  filmsQuery,
  rawItemQuery,
  recentQuery,
  showsQuery,
} from "../data/queries";
import type { SignedIn } from "../data/session";
import { idOf, rawFilm } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage } from "../test/stage";
import { focusFirst } from "../ui/focus";
import { destinationPath, detailsKey, settingsKey } from "./destinations";

const filmId = ItemId.parse("0123456789abcdef0123456789abcdef");

/** Home with one film on its stage and no rows, so its Play and Details are there to land on. */
const seedHome = (queryClient: QueryClient, ctx: SignedIn): void => {
  queryClient.setQueryData(featuredQuery(ctx).queryKey, [rawFilm(1)]);

  for (const query of [continueWatchingQuery, recentQuery, showsQuery, filmsQuery]) {
    queryClient.setQueryData(query(ctx).queryKey, []);
  }
};

describe("the stage layout", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("draws the top line with Home as the page you are on", async () => {
    await renderStage({ at: destinationPath.home, seed: seedHome });

    const nav = page.getByRole("navigation", { name: "Destinations" });
    await expect.element(nav).toBeVisible();

    const names = nav
      .getByRole("button")
      .elements()
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);

    expect(names).toStrictEqual(["Movies", "Search", "Shows"]);
    await expect
      .element(page.getByRole("button", { name: "Home" }))
      .toHaveAttribute("aria-current", "page");
  });

  it("replaces the destination when one is picked on the top line", async () => {
    const { router } = await renderStage({ at: destinationPath.home, seed: seedHome });
    const { length } = router.history;

    await expect.poll(() => focusFirst("a-dest-movies")).toBe(true);
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe("/movies");
    expect(router.history).toHaveLength(length);
    await expect
      .element(page.getByRole("button", { name: "Movies" }))
      .toHaveAttribute("aria-current", "page");
  });

  it("goes Home from another destination's top line, onto the crane", async () => {
    const { router } = await renderStage({ at: "/movies", seed: seedHome });

    await expect.poll(() => focusFirst("a-dest-movies")).toBe(true);
    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.home);
    await expect.poll(getCurrentFocusKey).toBe("a-dest-home");
  });

  it("leaves a deep-linked title page for the destination it came from", async () => {
    const { router } = await renderStage({
      at: `/title/${filmId}?from=shows`,
      seed: (queryClient, ctx) => {
        // Back lands on Shows, which reads the same rows Home does.
        seedHome(queryClient, ctx);
        queryClient.setQueryData(rawItemQuery(ctx, filmId).queryKey, {
          Id: filmId,
          Name: "Film 1",
          Type: "Movie",
        });
      },
    });

    await expect.element(page.getByRole("heading", { name: "Film 1" })).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Shows" }))
      .toHaveAttribute("aria-current", "page");
    await userEvent.keyboard("{Escape}");

    await expect.poll(() => router.state.location.pathname).toBe("/shows");
    await expect.poll(getCurrentFocusKey).toBe("a-dest-shows");
  });

  it("returns to the focus Home was left on when a screening ends", async () => {
    const film = rawFilm(1);
    const id = idOf(film);

    const { router } = await renderStage({
      at: destinationPath.home,
      seed: (queryClient, ctx) => {
        seedHome(queryClient, ctx);
        queryClient.setQueryData(rawItemQuery(ctx, id).queryKey, film);
      },
    });

    await expect.poll(() => focusFirst(detailsKey)).toBe(true);
    await router.navigate({ to: "/screening/$id", params: { id }, search: { start: 0 } });
    expect(router.state.location.pathname).toBe(`/screening/${id}`);

    router.history.back();

    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.home);
    await expect.poll(getCurrentFocusKey).toBe(detailsKey);
  });

  it("asks to leave from Home's top line, and Stay goes back to it", async () => {
    await renderStage({ at: destinationPath.home, seed: seedHome });

    await expect.poll(() => focusFirst("a-dest-home")).toBe(true);
    await userEvent.keyboard("{Escape}");

    await expect
      .element(page.getByRole("region", { name: "Leave harakiri?", exact: true }))
      .toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe("exit-stay");

    await userEvent.keyboard("{Escape}");

    await expect
      .element(page.getByRole("region", { name: "Leave harakiri?", exact: true }))
      .not.toBeInTheDocument();
    await expect.poll(getCurrentFocusKey).toBe("a-dest-home");
  });

  it("opens Settings on Menu, pushed", async () => {
    const { router } = await renderStage({ at: destinationPath.home, seed: seedHome });
    const { length } = router.history;

    await expect.poll(() => focusFirst("a-play")).toBe(true);
    await userEvent.keyboard("{ContextMenu}");

    await expect.poll(() => router.state.location.pathname).toBe("/settings");
    expect(router.history).toHaveLength(length + 1);
  });

  it("comes back from Settings onto the cog it was opened from", async () => {
    const films = [rawFilm(1), rawFilm(2)];

    const { router } = await renderStage({
      at: destinationPath.movies,
      seed: (queryClient, ctx) => {
        seedHome(queryClient, ctx);
        // Posters under the top line: a first card the return could fall back to.
        queryClient.setQueryData(filmsQuery(ctx).queryKey, films);

        for (const film of films) {
          queryClient.setQueryData(rawItemQuery(ctx, idOf(film)).queryKey, film);
        }
      },
    });

    await expect.poll(() => focusFirst(settingsKey)).toBe(true);
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => router.state.location.pathname).toBe("/settings");

    router.history.back();

    await expect.poll(() => router.state.location.pathname).toBe(destinationPath.movies);
    await expect.poll(getCurrentFocusKey).toBe(settingsKey);
  });

  it("records a request nothing seeded, and rejects it", async () => {
    const { requests } = await renderStage({ at: `/title/${filmId}?from=home` });

    await expect
      .poll(() => requests)
      .toStrictEqual([
        `http://jellyfin.invalid/Items/${filmId}?userId=fedcba9876543210fedcba9876543210`,
      ]);
  });
});
