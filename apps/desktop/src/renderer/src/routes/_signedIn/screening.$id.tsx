import { ItemId } from "@harakiri/jellyfin";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { rawItemQuery } from "../../data/queries";
import { ScreeningScreen } from "../../screening/screening-screen";
import { destinations } from "../../stage/destinations";

const search = z.object({
  start: z.number().int().nonnegative().catch(0),
  audio: z.number().int().optional().catch(undefined),
  subtitle: z.number().int().optional().catch(undefined),
  /**
   * The destination that started a screening with no title page behind it (Home's carousel). A
   * finished screening then becomes that title page, opened over it, as the PRD's player acceptance
   * asks. Without it, a finished screening goes back where it was started.
   */
  titleOver: z.enum(destinations).optional().catch(undefined),
});

const Screening = () => {
  const { id } = Route.useParams();

  // Playing the next episode replaces the route with a new id: a new screening, from the house.
  return <ScreeningScreen key={id} />;
};

export const Route = createFileRoute("/_signedIn/screening/$id")({
  params: { parse: ({ id }) => ({ id: ItemId.parse(id) }), stringify: ({ id }) => ({ id }) },
  validateSearch: search,
  loader: async ({ context: { queryClient, signedIn }, params }) =>
    await queryClient.query({ ...rawItemQuery(signedIn, params.id), staleTime: "static" }),
  component: Screening,
});
