import { createFileRoute } from "@tanstack/react-router";
import { noop } from "es-toolkit";

import { continueWatchingQuery, showsQuery } from "../../../data/queries";
import { Browse } from "../../../screens/browse";

const Shows = () => <Browse kind="shows" />;

export const Route = createFileRoute("/_signedIn/_stage/shows")({
  staticData: { destination: "shows" },
  loader: ({ context: { queryClient, signedIn } }) => {
    // Both at once, so the shows in progress never wait for the shows to arrive first.
    void queryClient.query(showsQuery(signedIn)).catch(noop);
    void queryClient.query(continueWatchingQuery(signedIn)).catch(noop);
  },
  component: Shows,
});
