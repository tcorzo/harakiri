import { useEffect } from "react";

import { focusFirst } from "../ui/focus";
import { SheetChoice, SheetLine, StageSheet } from "../ui/sheet";
import type { TrackOption } from "./tracks";

const trackKey = (position: number): string => `track-${position}`;

/**
 * The stage's side sheet listing tracks, over the dimmed house; Back closes it without changing
 * the choice. `chosen` is the stream playing, or null when none of `options` is known to be.
 */
export const TrackPicker = ({
  title,
  options,
  chosen,
  onChoose,
  onClose,
}: {
  readonly title: string;
  readonly options: readonly TrackOption[];
  readonly chosen: number | null;
  readonly onChoose: (index: number) => void;
  readonly onClose: () => void;
}) => {
  const chosenPosition = Math.max(
    0,
    options.findIndex((option) => option.index === chosen)
  );

  useEffect(() => {
    focusFirst(trackKey(chosenPosition), trackKey(0));
  }, [chosenPosition]);

  return (
    <StageSheet title={title} focusKey="track-picker" onClose={onClose} dim>
      {options.map((option, position) => {
        const isChosen = option.index === chosen;
        const detail = isChosen ? "Chosen" : option.detail;

        return (
          <SheetLine
            key={option.index}
            focusKey={trackKey(position)}
            label={`${option.label}${isChosen ? ", chosen" : ""}`}
            current={isChosen}
            then={() => {
              onChoose(option.index);
            }}
          >
            <SheetChoice name={option.label} detail={detail} />
          </SheetLine>
        );
      })}
    </StageSheet>
  );
};
