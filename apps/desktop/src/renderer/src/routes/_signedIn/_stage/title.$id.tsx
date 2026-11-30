import { ItemId } from "@harakiri/jellyfin";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { kindOf, toEntry } from "../../../data/entry";
import {
  rawItemQuery,
  seasonEpisodesQuery,
  seriesNextUpQuery,
  showSeasonsQuery,
  titleQuery,
} from "../../../data/queries";
import { useSignedIn } from "../../../data/session";
import { FilmStage } from "../../../screens/film";
import { SeriesStage, seriesArrival } from "../../../screens/series";
import { destinations, titlePath } from "../../../stage/destinations";
import { useReturns } from "../../../stage/returns";

const titleSearch = z.object({
  /** The destination the page opened over: the top line marks it, and Back returns there. */
  from: z.enum(destinations).catch("home"),
  /** The episode a series page opens on, a deep link read once as the page arrives. */
  episode: ItemId.optional().catch(undefined),
});

/** A title's page: a series' own, and a film's for everything else, as the stage opens them. */
const TitleStage = () => {
  const ctx = useSignedIn();
  const { id } = Route.useParams();
  const { episode } = Route.useSearch();
  const { data: item } = useSuspenseQuery(rawItemQuery(ctx, id));

  return kindOf(item.Type) === "Series" ? (
    <SeriesStage key={id} id={id} episode={episode} />
  ) : (
    <FilmStage key={id} id={id} />
  );
};

export const Route = createFileRoute("/_signedIn/_stage/title/$id")({
  params: { parse: ({ id }) => ({ id: ItemId.parse(id) }), stringify: ({ id }) => ({ id }) },
  validateSearch: titleSearch,
  loader: async ({ context: { queryClient, signedIn }, params, location }) => {
    // Read here, not as loader deps: nothing on the page rewrites the search, and the episode is
    // only where the page arrives.
    const { from, episode } = titleSearch.parse(location.search);

    const item = await queryClient.query({
      ...rawItemQuery(signedIn, params.id),
      staleTime: "static",
    });

    const entry = toEntry(item);

    // An episode is shown on its series' page, on its still.
    if (entry.kind === "Episode" && entry.series !== null) {
      throw redirect({
        to: titlePath,
        params: { id: entry.series.id },
        search: { from, episode: entry.id },
        replace: true,
      });
    }

    // A series page offers its next episode the moment it opens, so the seasons, Next up and the
    // episode it opens on load together, then the opening season's episodes; Play then exists to
    // take focus. An episode that cannot be read is no episode: the page opens on Next up.
    if (entry.kind === "Series") {
      const [seasons, next, asked] = await Promise.all([
        queryClient.query({ ...showSeasonsQuery(signedIn, params.id), staleTime: "static" }),
        queryClient.query({ ...seriesNextUpQuery(signedIn, params.id), staleTime: "static" }),
        episode === undefined
          ? null
          : queryClient
              .query({ ...titleQuery(signedIn, episode), staleTime: "static" })
              .catch(() => null),
      ]);

      const { season } = seriesArrival({
        seriesId: params.id,
        seasons,
        next,
        left: useReturns.getState().titles[params.id],
        asked: asked?.entry,
      });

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
