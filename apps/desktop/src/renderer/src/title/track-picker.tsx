import { useEffect } from "react";

import type { TrackOption } from "../screens/tracks";
import { focusFirst } from "../ui/focus";
import { SheetLine, StageSheet } from "../ui/sheet";

export type { TrackOption } from "../screens/tracks";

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
            {/* A track is a fact, so its name sets at the running width; what it is for sits under it. */}
            <span className="flex min-w-0 flex-col py-2">
              <span className="truncate text-[1.875rem]/[1.15] font-[540]">{option.label}</span>
              {detail === undefined ? null : (
                <span className="stretch-condensed truncate text-[1.5rem]/[1.3] font-[560] opacity-80">
                  {detail}
                </span>
              )}
            </span>
          </SheetLine>
        );
      })}
    </StageSheet>
  );
};
