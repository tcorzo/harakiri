import { useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { memo } from "react";
import type { ReactNode, Ref } from "react";

import { CraneMark } from "../ui/brand";
import { CogMark, SearchMark } from "../ui/glyphs";
import { destinationKey, destinationName, destinations, settingsKey } from "./destinations";
import type { Destination } from "./destinations";
import { topLineItemClass } from "./wash";

/** Where you are reads in paper and sits on the panel's fill; the other destinations are dim. */
const tone = (current: boolean): string => (current ? "text-paper" : "text-paper-dim");

const centred = destinations.filter((destination) => destination !== "home");

/** One item of the top line: a quiet word or mark that docks when lit. */
const TopLineItem = ({
  focusKey,
  label,
  current,
  className,
  onPress,
  children,
}: {
  readonly focusKey: string;
  /** The accessible name, where the item is a mark rather than a word. */
  readonly label?: string;
  /** Whether this is where you are; left out on the cog, which is never a place on the stage. */
  readonly current?: boolean;
  readonly className: string;
  readonly onPress: () => void;
  readonly children: ReactNode;
}) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey });

  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-current={current === true ? "page" : undefined}
      onClick={onPress}
      data-af="word"
      className={`${topLineItemClass} ${className}`}
    >
      {children}
    </button>
  );
};

/** The top line: the crane (Home), Movies, the search mark and Shows centred, the cog (Settings). */
const TopLineView = ({
  ref,
  current,
  onPick,
  onSettings,
}: {
  /** The line's element, which the top wash measures the picture under. */
  readonly ref: Ref<HTMLElement>;
  readonly current: Destination;
  readonly onPick: (destination: Destination) => void;
  readonly onSettings: () => void;
}) => (
  <header
    ref={ref}
    className="stage-top-line top-safe-y inset-x-safe-x absolute grid grid-cols-[1fr_auto_1fr] items-end"
  >
    {/* The crane is the way Home: it takes focus like any nav item, and its red dot stays red. */}
    <TopLineItem
      focusKey={destinationKey("home")}
      label={destinationName.home}
      current={current === "home"}
      className={`stage-top-crane flex h-[4.25rem] justify-self-start ${tone(current === "home")}`}
      onPress={() => {
        onPick("home");
      }}
    >
      <CraneMark className="block h-[3.25rem] w-auto" />
    </TopLineItem>
    <nav aria-label="Destinations" data-dock="destinations" className="flex items-center">
      {centred.map((destination) => {
        const mark = destination === "search";

        return (
          <TopLineItem
            key={destination}
            focusKey={destinationKey(destination)}
            label={mark ? destinationName[destination] : undefined}
            current={destination === current}
            className={`flex h-[3.5rem] items-center justify-center ${
              mark ? "w-[3.5rem]" : "stage-nav-word px-4"
            } ${tone(destination === current)}`}
            onPress={() => {
              onPick(destination);
            }}
          >
            {mark ? <SearchMark className="size-[1.875rem]" /> : destinationName[destination]}
          </TopLineItem>
        );
      })}
    </nav>
    <TopLineItem
      focusKey={settingsKey}
      label="Settings"
      className="stage-top-cog text-paper flex size-[3.5rem] items-center justify-center justify-self-end"
      onPress={onSettings}
    >
      <CogMark className="size-[2.125rem]" />
    </TopLineItem>
  </header>
);

/** Memoized on stable props: the layout re-renders as the wash is measured, the line does not. */
export const TopLine = memo(TopLineView);
