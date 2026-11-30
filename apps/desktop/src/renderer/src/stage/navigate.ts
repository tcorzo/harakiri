import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";

import type { Entry } from "../data/entry";
import { useCurrentDestination, useStagePlace } from "./current";
import { destinationPath, titlePath } from "./destinations";
import type { Destination } from "./destinations";
import { useReturns } from "./returns";

/**
 * Opens a title page over the destination you are in, pushed, so Back returns to the focused card
 * (the layout records it as you leave). An episode opens its series with the episode focused.
 */
export const useOpenTitle = (): ((entry: Entry) => void) => {
  const navigate = useNavigate();
  const from = useCurrentDestination();

  return useCallback(
    (entry: Entry) => {
      if (entry.kind === "Episode" && entry.series !== null) {
        void navigate({
          to: titlePath,
          params: { id: entry.series.id },
          search: { from, episode: entry.id },
        });

        return;
      }

      void navigate({ to: titlePath, params: { id: entry.id }, search: { from } });
    },
    [navigate, from]
  );
};

/**
 * Switches destination, replaced, so history stays one step deep. Another destination opens fresh;
 * the one on screen, which does not remount, keeps its place. From a title page, its `from` is
 * another screen too: it mounts again, fresh.
 */
export const useGoTo = (): ((destination: Destination) => void) => {
  const navigate = useNavigate();
  const place = useStagePlace();
  const showing = place.route === "destination" ? place.destination : null;

  return useCallback(
    (destination: Destination) => {
      if (destination !== showing) {
        useReturns.getState().forget(destination);
      }

      void navigate({ to: destinationPath[destination], replace: true });
    },
    [navigate, showing]
  );
};
