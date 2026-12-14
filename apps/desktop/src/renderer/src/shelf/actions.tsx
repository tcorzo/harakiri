import { useAction } from "../ui/actions";
import type { ActionProps } from "../ui/actions";
import { PlayMark } from "../ui/glyphs";

/*
 * The stage's Play and quiet action. They differ from `ui/actions`' PlayAction and QuietAction in
 * focus only: no ring and no paper inversion, but what `ui/focus.css` draws for [data-af="play"] and [data-af="word"]. Play's
 * weight and tracking are the stage type's (`ui/stage-type.css`).
 */

interface StageActionProps extends ActionProps {
  /** Reduced sits under a title that should lead, such as the film on Home's carousel. */
  readonly size?: "full" | "reduced";
}

/** Play and Resume: the one red block that carries type. */
export const StagePlayAction = (props: StageActionProps) => {
  const { ref } = useAction(props);

  return (
    <button
      ref={ref}
      type="button"
      data-af="play"
      aria-label={props.label}
      tabIndex={props.focusable === false ? -1 : undefined}
      onClick={props.onPress}
      className={`bg-play text-play-ink flex shrink-0 items-center gap-4 ${
        props.size === "reduced"
          ? "h-[3.6rem] px-[1.6rem] text-[1.8rem]"
          : "text-heading h-[4.5rem] px-8"
      }`}
    >
      <PlayMark className="size-[0.85em]" />
      <span>{props.children ?? props.label}</span>
    </button>
  );
};

/** Every other action is type alone, Dim Paper at rest: no frame, so Play is the only shape in the line. */
export const StageQuietAction = (props: StageActionProps) => {
  const { ref } = useAction(props);

  return (
    <button
      ref={ref}
      type="button"
      data-af="word"
      aria-label={props.label}
      tabIndex={props.focusable === false ? -1 : undefined}
      onClick={props.onPress}
      className={`text-paper-dim flex shrink-0 items-center gap-3 font-[500] ${
        props.size === "reduced" ? "h-[3.6rem] px-4 text-[1.5rem]" : "text-body h-[4.5rem] px-5"
      }`}
    >
      {props.children ?? props.label}
    </button>
  );
};
