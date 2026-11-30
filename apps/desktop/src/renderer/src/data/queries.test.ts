import { ItemId } from "@harakiri/jellyfin";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Session } from "../../../shared/bridge";
import type { PlayerEvent } from "../../../shared/bridge";
import { toEntry } from "./entry";
import {
  continueWatchingQuery,
  creditsQuery,
  featuredQuery,
  filmsQuery,
  playedKeys,
  recentQuery,
  refetchWhenReported,
  searchQuery,
  seasonEpisodesQuery,
  seriesNextUpQuery,
  showSeasonsQuery,
  showsQuery,
} from "./queries";
import { signedIn } from "./session";

const ctx = signedIn(
  Session.parse({
    serverUrl: "http://jf.test",
    serverId: "s",
    serverName: "Test",
    serverVersion: "10.11.0",
    userId: "fedcba9876543210fedcba9876543210",
    userName: "tester",
    accessToken: "token",
    deviceId: "device-1",
  })
);

const entry = toEntry({ Id: "0123456789abcdef0123456789abcdef", Name: "Film", Type: "Movie" });

const listeners = new Set<(event: PlayerEvent) => void>();

const emit = (phase: PlayerEvent["phase"], itemId = entry.id) => {
  for (const listener of listeners) {
    listener({
      phase,
      itemId,
      positionTicks: 0,
      facts: [],
      downgrades: [],
      transcodeReasons: [],
      unreadable: false,
    });
  }
};

Object.defineProperty(window, "harakiri", {
  configurable: true,
  value: {
    player: {
      onEvent: (listener: (event: PlayerEvent) => void) => {
        listeners.add(listener);

        return () => listeners.delete(listener);
      },
    },
  },
});

describe("queries", () => {
  afterEach(() => {
    listeners.clear();
  });

  it("keeps the carousel's films for the session, long after Home stopped reading them", async () => {
    vi.useFakeTimers();

    try {
      const queryClient = new QueryClient();
      await queryClient.query({
        ...featuredQuery(ctx),
        queryFn: async () => await Promise.resolve([{ Id: entry.id, Name: "Film" }]),
      });
      // Well past the default gcTime of 5 minutes, with nothing observing the query.
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

      expect(queryClient.getQueryData(featuredQuery(ctx).queryKey)).toStrictEqual([
        { Id: entry.id, Name: "Film" },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the played item is refetched only once the server has the stop report, and only once", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
    refetchWhenReported(queryClient, ctx, entry);

    emit("stopped");
    emit("reported", ItemId.parse("ffffffffffffffffffffffffffffffff"));
    expect(invalidate).not.toHaveBeenCalled();

    emit("reported");
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey?.at(-1))).toContain("resume");
    expect(listeners.size).toBe(0);
  });

  it("a played episode refreshes every row and page that shows it or its series", async () => {
    const series = ItemId.parse("11111111111111111111111111111111");

    const season = toEntry({
      Id: "22222222222222222222222222222222",
      Type: "Season",
      Name: "Season 1",
      SeriesId: series,
      IndexNumber: 1,
    });

    const person = ItemId.parse("44444444444444444444444444444444");

    const episode = toEntry({
      Id: "33333333333333333333333333333333",
      Type: "Episode",
      Name: "Episode 1",
      SeriesId: series,
      ParentIndexNumber: 1,
      IndexNumber: 1,
    });

    const queryClient = new QueryClient();

    const seeded: readonly (readonly unknown[])[] = [
      filmsQuery(ctx).queryKey,
      showsQuery(ctx).queryKey,
      continueWatchingQuery(ctx).queryKey,
      showSeasonsQuery(ctx, series).queryKey,
      seasonEpisodesQuery(ctx, series, season).queryKey,
      seriesNextUpQuery(ctx, series).queryKey,
      recentQuery(ctx).queryKey,
      searchQuery(ctx, "film").queryKey,
      creditsQuery(ctx, person).queryKey,
    ];

    for (const queryKey of seeded) {
      queryClient.setQueryData(queryKey, []);
    }

    await Promise.all(
      playedKeys(ctx, episode).map(async (queryKey) => {
        await queryClient.invalidateQueries({ queryKey });
      })
    );

    const stale = seeded.filter(
      (queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated !== true
    );

    expect(stale).toStrictEqual([]);
  });
});
