import { useEffect } from "react";

const lit = "data-af-lit";

/** Inside a Dock, the item its highlight stands on: the lit one, or the last one lit. */
const standing = "data-dock-at";

/** Set on a Dock for the frames in which focus enters it, so its highlight appears in place. */
const entering = "data-dock-entering";

const dockOf = (element: Element | null): Element | null => element?.closest("[data-dock]") ?? null;

/**
 * Keeps each Dock's highlight on the item it last stood on, so it fades where it is as focus
 * leaves, and marks a Dock that focus enters, so the highlight fades in on the item focus lands
 * on, not slides there from where it last stood. Inside one Dock it still slides.
 */
const standIn = (from: Element | null, to: Element | null): void => {
  const dock = dockOf(to);

  if (dock === null || to === null) {
    return;
  }

  if (dock !== dockOf(from)) {
    dock.setAttribute(entering, "");
    // Two frames: the highlight's new place is drawn without a transition before slides return.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        dock.removeAttribute(entering);
      });
    });
  }

  for (const element of dock.querySelectorAll(`[${standing}]`)) {
    if (element !== to) {
      element.removeAttribute(standing);
    }
  }

  to.setAttribute(standing, "");
};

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

      standIn(current, target);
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
