import { delay } from "es-toolkit";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { dockFrame, dockFramesAfter, isAt } from "../test/dock";
import type { DockFrame } from "../test/dock";
import { useFocusLit } from "./focus-lit";

import "./stage.css";

/** The top line in small: the crane and the cog stand alone, the destinations share one Dock. */
const TopLine = () => {
  useFocusLit();

  return (
    <div data-stage="" style={{ display: "flex", gap: "4rem", alignItems: "center" }}>
      <button type="button" data-af="word">
        Crane
      </button>
      <nav aria-label="Destinations" data-dock="destinations" style={{ display: "flex" }}>
        {["Movies", "Search", "Shows"].map((name) => (
          <button key={name} type="button" data-af="word" className="stage-nav-word">
            {name}
          </button>
        ))}
      </nav>
      <button type="button" data-af="word">
        Cog
      </button>
    </div>
  );
};

const nav = (): Element => page.getByRole("navigation", { name: "Destinations" }).element();

const highlight = (): DockFrame => dockFrame(nav());

const framesAfter = async (act: () => void, ms: number): Promise<DockFrame[]> =>
  await dockFramesAfter(nav(), act, ms);

const focus =
  (name: string): (() => void) =>
  () => {
    page.getByRole("button", { name, exact: true }).element().focus();
  };

const settleMs = 400;

describe("the Dock's highlight", () => {
  it("fades out where it stands when focus leaves the group for the crane", async () => {
    await render(<TopLine />);
    focus("Movies")();
    await delay(settleMs);
    const onMovies = highlight();

    const frames = await framesAfter(focus("Crane"), 300);

    expect(frames.filter((frame) => !isAt(frame, onMovies))).toStrictEqual([]);
    expect(frames.at(-1)?.opacity).toBe(0);
  });

  it("fades in on the item focus enters, without travelling from where it last stood", async () => {
    await render(<TopLine />);
    focus("Shows")();
    await delay(settleMs);
    const onShows = highlight();
    focus("Movies")();
    await delay(settleMs);
    focus("Cog")();
    await delay(settleMs);

    // Back in from the cog: the highlight last stood on Movies, and focus enters on Shows.
    const frames = await framesAfter(focus("Shows"), 300);

    expect(frames.filter((frame) => frame.opacity > 0 && !isAt(frame, onShows))).toStrictEqual([]);
    expect(frames.at(-1)?.opacity).toBe(1);
  });

  it("still slides between the items inside the group", async () => {
    await render(<TopLine />);
    focus("Movies")();
    await delay(settleMs);
    const onMovies = highlight();
    focus("Shows")();
    await delay(settleMs);
    const onShows = highlight();
    focus("Movies")();
    await delay(settleMs);

    const frames = await framesAfter(focus("Shows"), 300);

    // Somewhere between the two, and lit the whole way.
    expect(frames.some((frame) => !isAt(frame, onMovies) && !isAt(frame, onShows))).toBe(true);
    expect(frames.every((frame) => frame.opacity === 1)).toBe(true);
  });
});
