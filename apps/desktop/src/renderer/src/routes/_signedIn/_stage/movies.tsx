import { createFileRoute } from "@tanstack/react-router";
import { noop } from "es-toolkit";

import { filmsQuery } from "../../../data/queries";
import { Browse } from "../../../screens/browse";

const Movies = () => <Browse kind="movies" />;

export const Route = createFileRoute("/_signedIn/_stage/movies")({
  staticData: { destination: "movies" },
  loader: ({ context: { queryClient, signedIn } }) => {
    // Started as the route matches; the screen suspends on it under the top line.
    void queryClient.query(filmsQuery(signedIn)).catch(noop);
  },
  component: Movies,
});
