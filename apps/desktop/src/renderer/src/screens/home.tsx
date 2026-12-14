import { noop } from "es-toolkit";

import { StagePlayAction, StageQuietAction } from "../shelf/actions";
import { detailsKey, playKey } from "../stage/destinations";
import { useArrival } from "../stage/returns";

/**
 * Home: the carousel and the rows under it. A stub until Task 5 builds it: Play and Details stand
 * where the carousel's are, so Back and Returns have Home's keys to land on.
 */
export const Home = () => {
  useArrival("home", playKey);

  return (
    <main
      aria-label="Home"
      className="px-safe-x absolute inset-0 flex flex-col gap-8 pt-[calc(var(--spacing-safe-y)+8rem)]"
    >
      <h1 className="text-title text-paper-dim">Home</h1>
      <div className="flex">
        <StagePlayAction focusKey={playKey} label="Play" onPress={noop} />
        <StageQuietAction focusKey={detailsKey} label="Details" onPress={noop} />
      </div>
    </main>
  );
};
