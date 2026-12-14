import { FocusContext, useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { noop } from "es-toolkit";
import { createContext, use, useCallback, useEffect, useRef } from "react";
import type { ComponentProps, ReactNode, RefObject } from "react";

import { useActionHandler, useNavigationGuard } from "../input/handlers";
import { ShelfHead } from "../shelf/rows";
import { ListAction } from "./actions";
import { holdFocusWithin } from "./focus";
import { SectionHead } from "./marks";

/** Runs a row's press: closing rows play the exit first; every press is dropped once it leaves. */
type Answer = (then: () => void, closes: boolean) => void;

const AnswerContext = createContext<Answer>((then) => {
  then();
});

// The exit mirrors the entrance in styles.css, faster and accelerating away from the first frame.
const exitTiming: KeyframeAnimationOptions = {
  duration: 160,
  easing: "cubic-bezier(0.4, 0, 1, 1)",
  fill: "forwards",
};

const reducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const noRelease = (): void => undefined;

interface SheetProps {
  readonly title: string;
  readonly focusKey: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * What every sheet does, whatever it looks like: it is a focus boundary that holds focus until its
 * owner answers it, Back closes it, and Menu, Play/Pause and the d-pad guards of the page under it
 * are taken unanswered. A row that closes it plays the exit first: the panel slides out, and the
 * dim, where the skin draws one, lifts.
 */
const useSheet = (focusKey: string, onClose: () => void) => {
  const { ref: panelRef, focusKey: boundary } = useFocusable<object, HTMLElement>({
    focusKey,
    isFocusBoundary: true,
  });

  const dimRef = useRef<HTMLDivElement>(null);
  const exits = useRef<Animation[] | null>(null);
  const release = useRef(noRelease);

  // Runs before the owner's own mount effect, which focuses a row inside the hold.
  useEffect(() => {
    if (panelRef.current !== null) {
      release.current = holdFocusWithin(panelRef.current);
    }

    return () => {
      release.current();

      for (const exit of exits.current ?? []) {
        exit.cancel();
      }
    };
  }, [panelRef]);

  // Stable, since it only reads refs, so the rows under the context do not re-render with the sheet.
  const answer = useCallback<Answer>(
    (then, closes) => {
      // Once the sheet is leaving, its answer is given: a later Back or press changes nothing.
      if (exits.current !== null) {
        return;
      }

      if (!closes) {
        then();

        return;
      }

      // The close hands focus back to the page, so the hold ends before it runs.
      const close = (): void => {
        release.current();
        then();
      };

      if (reducedMotion() || panelRef.current === null) {
        exits.current = [];
        close();

        return;
      }

      const running = [
        panelRef.current.animate([{ transform: "translateX(100%)" }], exitTiming),
        ...(dimRef.current === null ? [] : [dimRef.current.animate([{ opacity: 0 }], exitTiming)]),
      ];

      exits.current = running;

      // A cancelled exit (the page went away underneath) rejects, and must not close anything.
      Promise.all(running.map(async (exit) => await exit.finished))
        .then(close)
        .catch(() => null);
    },
    [panelRef]
  );

  useActionHandler(
    "back",
    () => {
      answer(onClose, true);
    },
    "modal"
  );
  // Menu and Play/Pause would act on the page under the question, so the sheet takes them unanswered.
  useActionHandler("menu", noop, "modal");
  useActionHandler("playPause", noop, "modal");
  // Outranks a guard from anything that mounts under the sheet; the spatial search stays inside it.
  useNavigationGuard(() => false, "modal");

  return { panelRef, boundary, dimRef, answer };
};

/** The house dimmed under a sheet. */
const Dim = ({ ref }: { readonly ref: RefObject<HTMLDivElement | null> }) => (
  <div
    ref={ref}
    aria-hidden="true"
    className="bg-house/50 animate-house-down absolute inset-0 z-20"
  />
);

/**
 * A raised panel from the right over a dimmed house, headed with the boxed section head; settings,
 * the exit sheet and the old library ask with it. Its owner focuses a row once it mounts. Its rows
 * are `SheetAction`s, so it can exit before it closes.
 */
export const Sheet = ({ title, focusKey, onClose, children }: SheetProps) => {
  const { panelRef, boundary, dimRef, answer } = useSheet(focusKey, onClose);

  return (
    <>
      <Dim ref={dimRef} />
      <FocusContext.Provider value={boundary}>
        <section
          ref={panelRef}
          aria-label={title}
          className="bg-ink-raised pr-safe-x py-safe-y animate-wings-in absolute inset-y-0 right-0 z-20 flex w-[46rem] flex-col gap-6 pl-12 shadow-[-1.5rem_0_4rem_var(--color-shade)]"
        >
          <SectionHead cue>{title}</SectionHead>
          {/* Rows keep their height and scroll when a list outgrows the sheet; the padding clears the focus ring. */}
          <div className="-mx-3 flex flex-col overflow-hidden px-3 py-3 *:shrink-0 *:scroll-my-3">
            <AnswerContext value={answer}>{children}</AnswerContext>
          </div>
        </section>
      </FocusContext.Provider>
    </>
  );
};

/**
 * A sheet row. Its press runs `then`; a row that `closes` (the default) plays the sheet's exit
 * first. Once the sheet is leaving, no row answers.
 */
export const SheetAction = ({
  then,
  closes = true,
  ...props
}: Omit<ComponentProps<typeof ListAction>, "onPress"> & {
  readonly then: () => void;
  readonly closes?: boolean;
}) => {
  const answer = use(AnswerContext);

  return (
    <ListAction
      {...props}
      onPress={() => {
        answer(then, closes);
      }}
    />
  );
};

/**
 * The stage's side sheet, a2's: narrower, headed with the shelf's head, and its rows `SheetLine`s
 * on one Dock, so a single paper highlight slides between them. It dims the house only when `dim`
 * asks; a2's season sheet leaves the page as it is.
 */
export const StageSheet = ({
  title,
  focusKey,
  onClose,
  dim = false,
  children,
}: SheetProps & { readonly dim?: boolean }) => {
  const { panelRef, boundary, dimRef, answer } = useSheet(focusKey, onClose);

  return (
    <>
      {dim ? <Dim ref={dimRef} /> : null}
      <FocusContext.Provider value={boundary}>
        <section
          ref={panelRef}
          aria-label={title}
          className="bg-ink-raised pr-safe-x py-safe-y animate-wings-in absolute inset-y-0 right-0 z-20 flex w-[40rem] flex-col gap-6 pl-12 shadow-[-1.5rem_0_4rem_var(--color-shade)]"
        >
          <ShelfHead>{title}</ShelfHead>
          <div data-dock="sheet" className="-mx-3 flex min-h-0 flex-col overflow-hidden px-3 py-2">
            <AnswerContext value={answer}>{children}</AnswerContext>
          </div>
        </section>
      </FocusContext.Provider>
    </>
  );
};

/**
 * A stage sheet's row: a Dock line, a finer line than the list's 4.5rem, so twelve seasons and
 * Specials stand in one sheet. `current` is the choice showing, set in full paper. Its press runs
 * `then` as `SheetAction`'s does.
 */
export const SheetLine = ({
  focusKey,
  label,
  current,
  then,
  closes = true,
  onFocus,
  children,
}: {
  readonly focusKey: string;
  readonly label: string;
  readonly current: boolean;
  readonly then: () => void;
  readonly closes?: boolean;
  readonly onFocus?: () => void;
  readonly children: ReactNode;
}) => {
  const answer = use(AnswerContext);

  const { ref } = useFocusable<object, HTMLButtonElement>({
    focusKey,
    onFocus: ({ node }) => {
      node.scrollIntoView({ block: "nearest" });
      onFocus?.();
    },
  });

  return (
    <button
      ref={ref}
      type="button"
      data-af="line"
      // The sheet's hold finds what may take focus by this.
      data-focus-key={focusKey}
      aria-current={current ? "true" : undefined}
      aria-label={label}
      onClick={() => {
        answer(then, closes);
      }}
      className={`flex min-h-[3.75rem] w-full shrink-0 items-center gap-6 px-4 text-left ${
        current ? "text-paper" : "text-paper-dim"
      }`}
    >
      {children}
    </button>
  );
};
