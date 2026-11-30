import { createFileRoute } from "@tanstack/react-router";

import { Browse } from "../../../screens/browse";

const Shows = () => <Browse kind="shows" />;

export const Route = createFileRoute("/_signedIn/next/shows")({
  staticData: { destination: "shows" },
  component: Shows,
});
