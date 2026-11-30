import type { ItemId } from "@harakiri/jellyfin";
import { match, P } from "ts-pattern";

import type { StagePlace } from "./current";
import { destinationKey, detailsKey, isTopLineKey, playKey } from "./destinations";
import type { Destination } from "./destinations";

/** Where Back was pressed: the stage place, with what is read at the press. */
export type BackPlace =
  | (Extract<StagePlace, { readonly route: "title" }> & {
      /** False on a deep link or a cold start: nothing of the app's is behind the page. */
      readonly canGoBack: boolean;
    })
  | (Extract<StagePlace, { readonly route: "destination" }> & {
      readonly focusKey: string | null;
    });

export type BackMove =
  | { readonly do: "history-back" }
  | { readonly do: "go"; readonly destination: Destination }
  | { readonly do: "drop-person"; readonly person: ItemId }
  | { readonly do: "focus"; readonly key: string }
  /** Home's top line: ask to leave the app. */
  | { readonly do: "leave" };

const onHome: ReadonlySet<string> = new Set([playKey, detailsKey]);

/** What Back does on the stage: each press climbs one step towards Home's top line, then out. */
export const backMove = (place: BackPlace): BackMove =>
  match(place)
    .returnType<BackMove>()
    .with({ route: "title", canGoBack: true }, () => ({ do: "history-back" }))
    .with({ route: "title" }, ({ from }) => ({ do: "go", destination: from }))
    .with({ person: P.not(null) }, ({ person }) => ({ do: "drop-person", person }))
    .with({ route: "destination" }, ({ destination, focusKey }) => {
      if (focusKey !== null && isTopLineKey(focusKey)) {
        return destination === "home" ? { do: "leave" } : { do: "go", destination: "home" };
      }

      if (destination === "home" && (focusKey === null || !onHome.has(focusKey))) {
        return { do: "focus", key: playKey };
      }

      return { do: "focus", key: destinationKey(destination) };
    })
    .exhaustive();
