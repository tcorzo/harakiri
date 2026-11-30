import type { ItemId } from "@harakiri/jellyfin";
import { useRouterState } from "@tanstack/react-router";

import { searchRoute, titleRoute } from "./destinations";
import type { Destination } from "./destinations";

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** Set on each destination's route: the top line marks it as where you are. */
    readonly destination?: Destination;
  }
}

/** Where you are on the stage: a title page over the destination it opened from, or a destination. */
export type StagePlace =
  | { readonly route: "title"; readonly from: Destination }
  | {
      readonly route: "destination";
      readonly destination: Destination;
      /** The person whose credits Search shows, or null. */
      readonly person: ItemId | null;
    };

export const useStagePlace = (): StagePlace => {
  const own = useRouterState({ select: ({ matches }) => matches.at(-1)?.staticData.destination });
  const from = titleRoute.useMatch({ shouldThrow: false, select: (title) => title.search.from });

  const person = searchRoute.useMatch({
    shouldThrow: false,
    select: (search) => search.search.person ?? null,
  });

  if (from !== undefined) {
    return { route: "title", from };
  }

  return { route: "destination", destination: own ?? "home", person: person ?? null };
};

/** The destination you are in: the last match's, or on a title page the one it was opened from. */
export const useCurrentDestination = (): Destination => {
  const place = useStagePlace();

  return place.route === "title" ? place.from : place.destination;
};
