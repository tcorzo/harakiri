import type { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";

import { routeTree } from "./routeTree.gen";
import { ErrorScreen } from "./ui/error-screen";

/** The app's router on `history`: the app passes hash history, a test a memory one. */
export const createAppRouter = (history: RouterHistory, queryClient: QueryClient) =>
  createRouter({
    routeTree,
    history,
    context: { queryClient },
    defaultErrorComponent: ErrorScreen,
    defaultPendingMinMs: 0,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
