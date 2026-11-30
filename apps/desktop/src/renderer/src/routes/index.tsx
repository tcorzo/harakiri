import { createFileRoute, redirect } from "@tanstack/react-router";

import { sessionQuery } from "../data/session";
import { destinationPath } from "../stage/destinations";

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.query({ ...sessionQuery, staleTime: "static" });
    throw redirect({ to: session === null ? "/onboarding" : destinationPath.home });
  },
});
