import { useSyncExternalStore } from "react";

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

const subscribeReducedMotion = (onChange: () => void): (() => void) => {
  const list = window.matchMedia(reducedMotionQuery);
  list.addEventListener("change", onChange);

  return () => {
    list.removeEventListener("change", onChange);
  };
};

/** Whether the owner asked the system for reduced motion; follows the setting as it changes. */
export const useReducedMotion = (): boolean =>
  useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(reducedMotionQuery).matches);
