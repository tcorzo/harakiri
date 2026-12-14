import { ItemId } from "@harakiri/jellyfin";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { Search } from "../../../screens/search";

export const Route = createFileRoute("/_signedIn/_stage/search")({
  staticData: { destination: "search" },
  validateSearch: z.object({
    q: z.string().catch(""),
    /** The person whose credits are shown; Back drops it. */
    person: ItemId.optional().catch(undefined),
  }),
  component: Search,
});
