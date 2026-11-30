import { ItemId } from "@harakiri/jellyfin";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";

import { resetReturns, useReturns } from "../stage/returns";
import { installBridge, unstubbedBridge } from "../test/bridge";
import { forgetSession } from "./forget";
import { sessionQuery } from "./session";

const title = ItemId.parse("0123456789abcdef0123456789abcdef");

describe("forgetting the session", () => {
  afterEach(() => {
    installBridge();
    resetReturns();
  });

  it("forgets every Return and the film on Home's carousel, so the next server opens fresh", async () => {
    installBridge({
      ...unstubbedBridge,
      session: {
        ...unstubbedBridge.session,
        clear: async () => {
          await Promise.resolve();
        },
      },
    });

    const returns = useReturns.getState();
    returns.leave("movies", "a-card|films|x");
    returns.leave("home", "a-details");
    returns.leaveTitle(title, "a-play");
    returns.setCarouselFilm(ItemId.parse("cccccccccccccccccccccccccccccccc"));

    const queryClient = new QueryClient();
    await forgetSession(queryClient, { revoke: false });

    const { to, titles, carouselFilm } = useReturns.getState();
    expect({ to, titles, carouselFilm }).toStrictEqual({
      to: { home: "a-play" },
      titles: {},
      carouselFilm: null,
    });
    expect(queryClient.getQueryData(sessionQuery.queryKey)).toBeNull();
  });
});
