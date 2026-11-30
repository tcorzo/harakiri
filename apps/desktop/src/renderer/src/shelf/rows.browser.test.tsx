import { ServerUrl } from "@harakiri/jellyfin";
import {
  FocusContext,
  getCurrentFocusKey,
  useFocusable,
} from "@noriginmedia/norigin-spatial-navigation";
import { noop } from "es-toolkit";
import { useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";

import { toEntry } from "../data/entry";
import type { Entry } from "../data/entry";
import { useInputHub } from "../input/hub";
import { expectPaths } from "../test/dpad";
import { startSpatial, stopSpatial } from "../test/spatial";
import { focusFirst } from "../ui/focus";
import { useFocusLit } from "../ui/focus-lit";
import { posterRow, stillRow } from "./cards";
import { shelfCardKey } from "./keys";
import { CardTrack, RowStack } from "./rows";
import type { StackLayout, StackRow } from "./rows";

import "../ui/stage.css";

const server = ServerUrl.parse("http://jellyfin.invalid");

const films: readonly Entry[] = Array.from({ length: 16 }, (_, at) =>
  toEntry({ Id: String(at + 1).padStart(32, "0"), Name: `Film ${at + 1}`, Type: "Movie" })
);

const keys: readonly string[] = films.map((film) => shelfCardKey("r", film.id));

const keyOf = (at: number): string => keys[at] ?? "";

/** The stage root, driven through the input hub, with the focus mark mounted. */
const Stage = ({ children }: { readonly children: ReactNode }) => {
  useInputHub();
  useFocusLit();

  const { ref, focusKey } = useFocusable<object, HTMLElement>({
    focusKey: "stage",
    trackChildren: true,
  });

  return (
    <FocusContext.Provider value={focusKey}>
      <main ref={ref} data-stage="" aria-label="Stage" className="pt-24">
        {children}
      </main>
    </FocusContext.Provider>
  );
};

/** One row of posters, at Recently Added's pitch and height. */
const Shelf = () => (
  <Stage>
    <CardTrack
      rowId="r"
      entries={films}
      preset={posterRow}
      server={server}
      onFocusEntry={noop}
      onPressEntry={noop}
    />
  </Stage>
);

const resume: readonly Entry[] = Array.from({ length: 4 }, (_, at) =>
  toEntry({ Id: String(at + 101).padStart(32, "0"), Name: `Resume ${at + 1}`, Type: "Movie" })
);

const stacked: readonly StackRow[] = [
  { id: "resume", name: "Continue Watching", entries: resume, preset: stillRow },
  { id: "recent", name: "Recently Added", entries: films, preset: posterRow },
];

const inPlace: StackLayout = { gapRem: 2.5, anchorRem: 0, idle: "in-place", slideMs: 0 };

const Stack = () => {
  const [active, setActive] = useState(-1);

  return (
    <Stage>
      <RowStack
        rows={stacked}
        active={active}
        layout={inPlace}
        server={server}
        onFocusEntry={(_, rowId) => {
          setActive(stacked.findIndex((row) => row.id === rowId));
        }}
        onPressEntry={noop}
      />
    </Stage>
  );
};

const card = (name: string) => page.getByRole("button", { name });

describe("a shelf row on a real layout", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("Right walks the row card by card", async () => {
    await render(<Shelf />);
    focusFirst(keyOf(0));
    await expect.element(card("Film 1")).toHaveFocus();

    /* oxlint-disable eslint/no-await-in-loop -- ordered key presses, each acting where the last landed */
    for (let at = 2; at <= 4; at += 1) {
      await userEvent.keyboard("{ArrowRight}");
      await expect.element(card(`Film ${at}`)).toHaveFocus();
    }
    /* oxlint-enable eslint/no-await-in-loop */

    expect(getCurrentFocusKey()).toBe(keyOf(3));
  });

  it("a focused card grows to 1.1 inside the row's top room, so nothing clips it", async () => {
    await render(<Shelf />);
    focusFirst(keyOf(0));
    const focused = card("Film 1");
    await expect.element(focused).toHaveAttribute("data-af-lit");

    // 13.5rem at a 16px rem, grown to 1.1.
    await expect.poll(() => focused.element().getBoundingClientRect().width).toBeCloseTo(237.6, 0);

    // The row clips at its own box, and its cards rest 1.5rem (24px) below that edge.
    const rowTop = focused.element().closest(".overflow-hidden")?.getBoundingClientRect().top ?? 0;
    const cardTop = focused.element().getBoundingClientRect().top;
    expect(cardTop).toBeGreaterThanOrEqual(rowTop);
    expect(cardTop).toBeLessThan(rowTop + 24);
  });

  it("stacks two rows, and Down from the first row's first card lands on the second row's first", async () => {
    await render(<Stack />);
    await expect.element(page.getByRole("region", { name: "Continue Watching" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Recently Added" })).toBeVisible();

    await expectPaths([
      {
        from: "a-card|resume|00000000000000000000000000000101",
        press: ["down"],
        lands: "a-card|recent|00000000000000000000000000000001",
      },
    ]);
  });
});
