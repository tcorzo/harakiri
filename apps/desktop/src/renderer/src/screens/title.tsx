import { useSuspenseQuery } from "@tanstack/react-query";

import { kindOf } from "../data/entry";
import { rawItemQuery } from "../data/queries";
import { useSignedIn } from "../data/session";
import { titleRoute } from "../stage/destinations";
import { FilmStage } from "./film";
import { SeriesStage } from "./series";

/** A title's page: a series' own, and a film's for everything else, as a2 opens them. */
export const TitleStage = () => {
  const ctx = useSignedIn();
  const { id } = titleRoute.useParams();
  const { episode } = titleRoute.useSearch();
  const { data: item } = useSuspenseQuery(rawItemQuery(ctx, id));

  return kindOf(item.Type) === "Series" ? (
    <SeriesStage key={id} id={id} episode={episode} />
  ) : (
    <FilmStage key={id} id={id} />
  );
};
