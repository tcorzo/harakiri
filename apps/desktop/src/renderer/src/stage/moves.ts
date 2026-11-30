import type { Direction } from "@harakiri/input";

import { useNavigationGuard } from "../input/handlers";
import type { ClaimLayer } from "../input/handlers";
import { currentFocusKey, focusFirst } from "../ui/focus";

/**
 * What a d-pad press reaches on a screen: the keys to try in turn, `stay` to hold focus where it
 * is, or null to leave the press to the spatial search.
 */
export type Move = readonly string[] | "stay" | null;

/** A screen's d-pad rules as a pure function of the press and the focused key. */
export type MoveRule<Place> = (direction: Direction, key: string | null, place: Place) => Move;

/** Applies a move; true when the press was taken, so the spatial search must not run. */
export const applyMove = (move: Move): boolean => {
  if (move === null) {
    return false;
  }

  return move === "stay" || focusFirst(...move);
};

/**
 * Takes the moves `rule` decides for this screen. Screens guard at the page layer: the layout
 * claims no guard, and an overlay claim would beat the launcher card's and the sheets'.
 */
export const useMoveGuard = <Place>(
  rule: MoveRule<Place>,
  place: Place,
  layer: ClaimLayer = "page"
): void => {
  useNavigationGuard((direction) => applyMove(rule(direction, currentFocusKey(), place)), layer);
};
