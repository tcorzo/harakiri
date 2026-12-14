import { createFileRoute } from "@tanstack/react-router";
import { noop } from "es-toolkit";

import {
  continueWatchingQuery,
  featuredQuery,
  filmsQuery,
  recentQuery,
  showsQuery,
} from "../../../data/queries";
import { Home } from "../../../screens/home";

export const Route = createFileRoute("/_signedIn/_stage/library")({
  staticData: { destination: "home" },
  loader: async ({ context: { queryClient, signedIn } }) => {
    // Start every row's request at once; Home waits only for the carousel's films.
    void queryClient.query(continueWatchingQuery(signedIn)).catch(noop);
    void queryClient.query(recentQuery(signedIn)).catch(noop);
    void queryClient.query(showsQuery(signedIn)).catch(noop);
    void queryClient.query(filmsQuery(signedIn)).catch(noop);

    return await queryClient.query({ ...featuredQuery(signedIn), staleTime: "static" });
  },
  component: Home,
});
