import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import type { RegisteredRouter } from "@tanstack/react-router";
import { noop } from "es-toolkit";
import { onTestFinished, vi } from "vitest";
import { render } from "vitest-browser-react";

import { Session } from "../../../shared/bridge";
import type { HarakiriBridge } from "../../../shared/bridge";
import { sessionQuery, signedIn } from "../data/session";
import type { SignedIn } from "../data/session";
import { useLit } from "../library/lit";
import { createAppRouter } from "../router";
import { titlePath } from "../stage/destinations";
import { useReturns } from "../stage/returns";
import { installBridge, unstubbedBridge } from "./bridge";

/** An invented session on a server that does not exist: every query a test reads, it seeds. */
export const stageSession: Session = Session.parse({
  serverUrl: "http://jellyfin.invalid",
  serverId: "s",
  serverName: "Test",
  serverVersion: "10.11.0",
  userId: "fedcba9876543210fedcba9876543210",
  userName: "tester",
  accessToken: "token",
  deviceId: "device-1",
});

/**
 * The bridge a stage test starts from: signed in to `stageSession`, and a player that sends no
 * events, so a test can open `/screening/<id>`. Everything else rejects naming the method.
 */
export const stageBridge: HarakiriBridge = {
  ...unstubbedBridge,
  session: { ...unstubbedBridge.session, get: async () => await Promise.resolve(stageSession) },
  player: { ...unstubbedBridge.player, onEvent: () => noop },
};

const urlOf = (input: RequestInfo | URL): string =>
  input instanceof Request ? input.url : String(input);

/** The location of the title page for `id`. */
export const titleAt = (id: string): string => titlePath.replace("$id", id);

/**
 * Renders the app's real route tree at `at`, in a memory history, signed in to `stageSession`.
 * - `seed` fills the QueryClient before the first render, and seeded data never goes stale.
 * - `bridge` is merged over `stageBridge`, one namespace at a time.
 * - Returns, and the lit store the carousel keeps its film in, start from the app's first state.
 * - `fetch` is stubbed for the test: a request nothing seeded rejects, and its URL lands in
 *   `requests`.
 *
 * The test starts and stops spatial navigation itself (`test/spatial.ts`); the root route mounts
 * the input hub.
 */
export const renderStage = async ({
  at,
  seed,
  bridge,
}: {
  readonly at: string;
  readonly seed?: (queryClient: QueryClient, ctx: SignedIn) => void;
  readonly bridge?: Partial<HarakiriBridge>;
}): Promise<{
  readonly router: RegisteredRouter;
  readonly queryClient: QueryClient;
  readonly requests: readonly string[];
}> => {
  installBridge({ ...stageBridge, ...bridge });

  useReturns.setState(useReturns.getInitialState(), true);
  useLit.setState(useLit.getInitialState(), true);

  const requests: string[] = [];

  const fetchStub = vi.spyOn(window, "fetch").mockImplementation(async (input) => {
    const url = urlOf(input);
    requests.push(url);

    return await Promise.reject(new Error(`${url} was requested, and no test seeded it`));
  });

  onTestFinished(() => {
    fetchStub.mockRestore();
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });

  queryClient.setQueryData(sessionQuery.queryKey, stageSession);
  seed?.(queryClient, signedIn(stageSession));

  const router = createAppRouter(createMemoryHistory({ initialEntries: [at] }), queryClient);

  await render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );

  return { router, queryClient, requests };
};
