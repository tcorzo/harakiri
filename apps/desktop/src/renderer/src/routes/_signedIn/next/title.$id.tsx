import { ItemId } from "@harakiri/jellyfin";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { rawItemQuery } from "../../../data/queries";
import { TitleStage } from "../../../screens/title";
import { destinations } from "../../../stage/destinations";

export const Route = createFileRoute("/_signedIn/next/title/$id")({
  params: { parse: ({ id }) => ({ id: ItemId.parse(id) }), stringify: ({ id }) => ({ id }) },
  validateSearch: z.object({
    /** The destination the page opened over: the top line marks it, and Back returns there. */
    from: z.enum(destinations).catch("home"),
    /** The episode a series page opens on. */
    episode: ItemId.optional().catch(undefined),
  }),
  loader: async ({ context: { queryClient, signedIn }, params }) => {
    await queryClient.query({ ...rawItemQuery(signedIn, params.id), staleTime: "static" });
  },
  component: TitleStage,
});
