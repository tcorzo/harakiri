import { createFileRoute } from "@tanstack/react-router";

import { Browse } from "../../../screens/browse";

const Movies = () => <Browse kind="movies" />;

export const Route = createFileRoute("/_signedIn/next/movies")({
  staticData: { destination: "movies" },
  component: Movies,
});
