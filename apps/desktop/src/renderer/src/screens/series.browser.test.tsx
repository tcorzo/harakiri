import { orderSeasons } from "@harakiri/jellyfin";
import type { BaseItemDto } from "@harakiri/jellyfin/generated";
import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { toEntry } from "../data/entry";
import {
  rawItemQuery,
  seasonEpisodesQuery,
  seriesNextUpQuery,
  showSeasonsQuery,
  showsQuery,
} from "../data/queries";
import type { SignedIn } from "../data/session";
import { shelfCardKey } from "../shelf/keys";
import { playKey } from "../stage/destinations";
import { useReturns } from "../stage/returns";
import { expectPaths } from "../test/dpad";
import { idOf, rawEpisode, rawSeason, rawSeries } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage } from "../test/stage";
import { focusFirst } from "../ui/focus";
import { seasonLineKey, seasonRowId, selectKey } from "./series";

const series = rawSeries(1);
const seriesId = idOf(series);
const specials = rawSeason(series, 0);
const season1 = rawSeason(series, 1, { unplayed: 2 });
const season2 = rawSeason(series, 2, { unplayed: 3 });

const s0 = [rawEpisode(specials, 1)];

const s1 = [
  rawEpisode(season1, 1, { played: true }),
  rawEpisode(season1, 2, { played: true }),
  rawEpisode(season1, 3),
  rawEpisode(season1, 4),
];

const s2 = [rawEpisode(season2, 1), rawEpisode(season2, 2), rawEpisode(season2, 3)];

const card = (season: BaseItemDto, episode: BaseItemDto): string =>
  shelfCardKey(seasonRowId(toEntry(season)), idOf(episode));

/** The series, its three seasons in the server's order (Specials first) and their episodes. */
const seedSeries =
  (next: BaseItemDto | null) =>
  (queryClient: QueryClient, ctx: SignedIn): void => {
    queryClient.setQueryData(rawItemQuery(ctx, seriesId).queryKey, series);
    queryClient.setQueryData(
      showSeasonsQuery(ctx, seriesId).queryKey,
      orderSeasons([specials, season1, season2])
    );

    for (const [season, episodes] of [
      [specials, s0],
      [season1, s1],
      [season2, s2],
    ] as const) {
      queryClient.setQueryData(
        seasonEpisodesQuery(ctx, seriesId, toEntry(season)).queryKey,
        episodes
      );

      for (const episode of episodes) {
        queryClient.setQueryData(rawItemQuery(ctx, idOf(episode)).queryKey, episode);
      }
    }

    queryClient.setQueryData(seriesNextUpQuery(ctx, seriesId).queryKey, next);
  };

const nextUp = s1[2] ?? rawEpisode(season1, 3);

describe("the series page", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("is a landmark named by the series", async () => {
    await renderStage({ at: `/next/title/${seriesId}?from=home`, seed: seedSeries(nextUp) });

    await expect.element(page.getByRole("main", { name: "Series 1" })).toBeVisible();
  });

  it("names the next episode on Play, focused on arrival, with no request of its own", async () => {
    const { requests } = await renderStage({
      at: `/next/title/${seriesId}?from=home`,
      seed: seedSeries(nextUp),
    });

    await expect.element(page.getByRole("button", { name: "Play S1 E3, Episode 3" })).toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await expect
      .element(page.getByRole("button", { name: "Season 1, choose a season" }))
      .toBeVisible();
    expect(requests).toStrictEqual([]);
  });

  it("reads top to bottom: Play, the season select, the episodes at Next up", async () => {
    await renderStage({ at: `/next/title/${seriesId}?from=home`, seed: seedSeries(nextUp) });
    await expect.poll(getCurrentFocusKey).toBe(playKey);

    await expectPaths([
      { from: playKey, press: ["up"], lands: "a-dest-home" },
      { from: playKey, press: ["down"], lands: selectKey },
      { from: selectKey, press: ["down"], lands: card(season1, nextUp) },
      { from: card(season1, nextUp), press: ["up"], lands: selectKey },
      { from: selectKey, press: ["up"], lands: playKey },
      { from: playKey, press: ["left"], lands: playKey },
      { from: playKey, press: ["right"], lands: playKey },
      { from: selectKey, press: ["left"], lands: selectKey },
      { from: selectKey, press: ["right"], lands: selectKey },
    ]);
  });

  it("goes up from Play to the destination the page opened over", async () => {
    await renderStage({ at: `/next/title/${seriesId}?from=shows`, seed: seedSeries(nextUp) });

    await expectPaths([{ from: playKey, press: ["up"], lands: "a-dest-shows" }]);
  });

  it("lists the seasons in the sheet with Specials last, and Back closes it as it was", async () => {
    await renderStage({ at: `/next/title/${seriesId}?from=home`, seed: seedSeries(nextUp) });

    await expect.poll(() => focusFirst(selectKey)).toBe(true);
    await userEvent.keyboard("{Enter}");

    const sheet = page.getByRole("region", { name: "Seasons" });
    await expect.element(sheet).toBeVisible();
    expect(
      sheet
        .getByRole("button")
        .elements()
        .map((line) => line.textContent)
    ).toStrictEqual(["Season 1", "Season 2", "Specials"]);
    // The sheet opens on the season showing.
    await expect.poll(getCurrentFocusKey).toBe(seasonLineKey(0));
    await expect
      .element(sheet.getByRole("button", { name: /^Season 1/u }))
      .toHaveAttribute("aria-current", "true");

    await userEvent.keyboard("{Escape}");

    await expect.element(sheet).not.toBeInTheDocument();
    await expect.poll(getCurrentFocusKey).toBe(selectKey);
    await expect
      .element(page.getByRole("button", { name: "Season 1, choose a season" }))
      .toBeVisible();
  });

  it("shows a season chosen in the sheet and focuses its first unseen episode", async () => {
    await renderStage({ at: `/next/title/${seriesId}?from=home`, seed: seedSeries(nextUp) });

    await expect.poll(() => focusFirst(selectKey)).toBe(true);
    await userEvent.keyboard("{Enter}");
    await expect.poll(getCurrentFocusKey).toBe(seasonLineKey(0));
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByRole("button", { name: "Season 2, choose a season" }))
      .toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe(card(season2, s2[0] ?? nextUp));
  });

  it("opens on the episode it was asked for, in its season", async () => {
    const episode = s2[0] ?? nextUp;

    await renderStage({
      at: `/next/title/${seriesId}?from=search&episode=${idOf(episode)}`,
      seed: seedSeries(nextUp),
    });

    await expect
      .element(page.getByRole("button", { name: "Season 2, choose a season" }))
      .toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe(card(season2, episode));
  });

  it("resumes Next up where it was left, and Back from the screening lands on Play", async () => {
    const resuming = rawEpisode(season1, 3, { resume: 0.5 });

    const { router } = await renderStage({
      at: `/next/title/${seriesId}?from=home`,
      seed: seedSeries(resuming),
    });

    await expect
      .element(page.getByRole("button", { name: "Resume S1 E3, Episode 3" }))
      .toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${idOf(resuming)}`);
    expect(router.state.location.search).toMatchObject({
      start: resuming.UserData?.PlaybackPositionTicks,
    });

    router.history.back();

    await expect.poll(() => router.state.location.pathname).toBe(`/next/title/${seriesId}`);
    await expect.poll(getCurrentFocusKey).toBe(playKey);
  });

  it("plays an episode pressed in the row, and Back from the screening lands on its still", async () => {
    const episode = s2[1] ?? nextUp;

    const { router } = await renderStage({
      at: `/next/title/${seriesId}?from=home&episode=${idOf(s2[0] ?? nextUp)}`,
      seed: seedSeries(nextUp),
    });

    await expectPaths([
      { from: card(season2, s2[0] ?? nextUp), press: ["right"], lands: card(season2, episode) },
    ]);
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${idOf(episode)}`);

    router.history.back();

    await expect.poll(() => router.state.location.pathname).toBe(`/next/title/${seriesId}`);
    await expect.poll(getCurrentFocusKey).toBe(card(season2, episode));
  });

  it("offers the first episode again once the series is seen through", async () => {
    await renderStage({ at: `/next/title/${seriesId}?from=home`, seed: seedSeries(null) });

    await expect.element(page.getByRole("button", { name: "Play S1 E1, Episode 1" })).toBeVisible();
  });

  it("takes neither Menu nor the d-pad of the page while the sheet is open", async () => {
    const { router } = await renderStage({
      at: `/next/title/${seriesId}?from=home`,
      seed: seedSeries(nextUp),
    });

    await expect.poll(() => focusFirst(selectKey)).toBe(true);
    await userEvent.keyboard("{Enter}");
    await expect.poll(getCurrentFocusKey).toBe(seasonLineKey(0));

    await userEvent.keyboard("{ContextMenu}");
    await userEvent.keyboard("{ArrowUp}");

    expect(router.state.location.pathname).toBe(`/next/title/${seriesId}`);
    await expect.element(page.getByRole("region", { name: "Seasons" })).toBeVisible();
    expect(getCurrentFocusKey()).toBe(seasonLineKey(0));
  });

  it("returns from a screening to the still it started from, in the season chosen", async () => {
    const episode = s2[1] ?? nextUp;

    const { router } = await renderStage({
      at: `/next/title/${seriesId}?from=home`,
      seed: seedSeries(nextUp),
    });

    await expect.poll(() => focusFirst(selectKey)).toBe(true);
    await userEvent.keyboard("{Enter}");
    await expect.poll(getCurrentFocusKey).toBe(seasonLineKey(0));
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect.poll(getCurrentFocusKey).toBe(card(season2, s2[0] ?? nextUp));
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(getCurrentFocusKey).toBe(card(season2, episode));
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${idOf(episode)}`);

    router.history.back();

    await expect.poll(() => router.state.location.pathname).toBe(`/next/title/${seriesId}`);
    // The page is where it was, and the URL never learned the episode.
    expect({ ...router.state.location.search }).toStrictEqual({ from: "home" });
    await expect
      .element(page.getByRole("button", { name: "Season 2, choose a season" }))
      .toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe(card(season2, episode));
  });

  it("opens fresh on Next up from a destination, whatever it was left on", async () => {
    const { router } = await renderStage({
      at: "/next/shows",
      seed: (queryClient, ctx) => {
        seedSeries(nextUp)(queryClient, ctx);
        queryClient.setQueryData(showsQuery(ctx).queryKey, [series]);
      },
    });

    useReturns.getState().leaveTitle(seriesId, card(season2, s2[1] ?? nextUp));
    await router.navigate({
      to: "/next/title/$id",
      params: { id: seriesId },
      search: { from: "shows" },
    });

    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await expect
      .element(page.getByRole("button", { name: "Season 1, choose a season" }))
      .toBeVisible();
  });

  it("opens on Play when the episode asked for is not on the server", async () => {
    await renderStage({
      at: `/next/title/${seriesId}?from=home&episode=0123456789abcdef0123456789abcdef`,
      seed: seedSeries(nextUp),
    });

    await expect.poll(getCurrentFocusKey).toBe(playKey);
    await expect
      .element(page.getByRole("button", { name: "Season 1, choose a season" }))
      .toBeVisible();
  });

  it("opens an episode on its series' page, on its still", async () => {
    const episode = s2[0] ?? nextUp;

    const { router } = await renderStage({
      at: `/next/title/${idOf(episode)}?from=search`,
      seed: seedSeries(nextUp),
    });

    await expect.poll(() => router.state.location.pathname).toBe(`/next/title/${seriesId}`);
    expect({ ...router.state.location.search }).toStrictEqual({
      from: "search",
      episode: idOf(episode),
    });
    await expect.poll(getCurrentFocusKey).toBe(card(season2, episode));
  });

  it("names the episode on Play when it has no code, and draws no empty overview", async () => {
    const uncoded = { ...rawEpisode(season1, 3), IndexNumber: null };

    await renderStage({
      at: `/next/title/${seriesId}?from=home`,
      seed: (queryClient, ctx) => {
        seedSeries(uncoded)(queryClient, ctx);
        queryClient.setQueryData(rawItemQuery(ctx, seriesId).queryKey, {
          ...series,
          Overview: null,
        });
      },
    });

    await expect.element(page.getByRole("button", { name: "Play Episode 3" })).toBeVisible();

    const main = page.getByRole("main", { name: "Series 1" }).element();
    expect([...main.querySelectorAll("p")].filter((p) => p.textContent === "")).toStrictEqual([]);
  });
});
