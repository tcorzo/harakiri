import { ItemId } from "@harakiri/jellyfin";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";

import { useReturns } from "../stage/returns";
import { installBridge, unstubbedBridge } from "../test/bridge";
import { forgetSession } from "./forget";
import { sessionQuery } from "./session";

const title = ItemId.parse("0123456789abcdef0123456789abcdef");

describe("forgetting the session", () => {
  afterEach(() => {
    installBridge();
    useReturns.setState(useReturns.getInitialState(), true);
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
    returns.setHero("film-3");

    const queryClient = new QueryClient();
    await forgetSession(queryClient, { revoke: false });

    const { to, titles, hero } = useReturns.getState();
    expect({ to, titles, hero }).toStrictEqual({ to: { home: "a-play" }, titles: {}, hero: null });
    expect(queryClient.getQueryData(sessionQuery.queryKey)).toBeNull();
  });
});
