import { ItemId } from "@harakiri/jellyfin";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import {
  rawItemQuery,
  seasonEpisodesQuery,
  seriesNextUpQuery,
  showSeasonsQuery,
  titleQuery,
} from "../../../data/queries";
import { openingSeason } from "../../../screens/series";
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
  loaderDeps: ({ search: { episode } }) => ({ episode }),
  loader: async ({ context: { queryClient, signedIn }, params, deps: { episode } }) => {
    const item = await queryClient.query({
      ...rawItemQuery(signedIn, params.id),
      staleTime: "static",
    });

    // A series page offers its next episode the moment it opens, so the seasons, Next up and the
    // episode it opens on load together, then the opening season's episodes; Play then exists to
    // take focus.
    if (item.Type === "Series") {
      const [seasons, next, asked] = await Promise.all([
        queryClient.query({ ...showSeasonsQuery(signedIn, params.id), staleTime: "static" }),
        queryClient.query({ ...seriesNextUpQuery(signedIn, params.id), staleTime: "static" }),
        episode === undefined
          ? null
          : queryClient.query({ ...titleQuery(signedIn, episode), staleTime: "static" }),
      ]);

      const season = openingSeason(seasons, asked?.entry ?? next);

      if (season !== undefined) {
        await queryClient.query({
          ...seasonEpisodesQuery(signedIn, params.id, season),
          staleTime: "static",
        });
      }
    }
  },
  component: TitleStage,
});
