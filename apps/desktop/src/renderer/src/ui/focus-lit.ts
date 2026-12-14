import { useEffect } from "react";

const lit = "data-af-lit";

/** The element that should carry the mark: the focused one, while it is on the stage. */
const litTarget = (focused: Element | null): Element | null =>
  focused !== null && focused !== document.body && focused.closest("[data-stage]") !== null
    ? focused
    : null;

/**
 * Marks the focused element on the stage with [data-af-lit], which `focus.css` reads instead of
 * :focus. Chromium stops matching :focus while the window is in the background, and focus must
 * still show there, so the mark moves only when focus moves to another element, and leaves only
 * when focus goes to nothing while the window still has it. Mount it once, at the stage root.
 */
export const useFocusLit = (): void => {
  useEffect(() => {
    let current: Element | null = null;

    const mark = (focused: Element | null): void => {
      const target = litTarget(focused);

      for (const element of document.querySelectorAll(`[${lit}]`)) {
        if (element !== target) {
          element.removeAttribute(lit);
        }
      }

      target?.setAttribute(lit, "");
      current = target;
    };

    const onFocusIn = (event: FocusEvent): void => {
      mark(event.target instanceof Element ? event.target : null);
    };

    let pending: number | undefined;

    const onFocusOut = (): void => {
      window.clearTimeout(pending);
      pending = window.setTimeout(() => {
        if (document.hasFocus() && document.activeElement === document.body) {
          mark(null);
        }
      }, 0);
    };

    // An inactive window moves activeElement without sending focusin. The mark moves only when
    // the element it belongs on changes, so focus parked off the stage costs nothing per tick.
    const follow = window.setInterval(() => {
      const active = document.activeElement;

      if (document.hasFocus() || active === document.body) {
        return;
      }

      const target = litTarget(active);

      if (target !== current || target?.hasAttribute(lit) === false) {
        mark(active);
      }
    }, 100);

    mark(document.activeElement);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);

    return () => {
      window.clearInterval(follow);
      window.clearTimeout(pending);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      mark(null);
    };
  }, []);
};
