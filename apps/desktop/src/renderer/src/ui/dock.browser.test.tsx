import { delay } from "es-toolkit";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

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

interface Frame {
  readonly left: number;
  readonly right: number;
  readonly opacity: number;
}

/** A computed length such as "5.1875px", as a number of pixels. */
const px = (length: string): number => Number(length.replace(/px$/u, ""));

const highlight = (): Frame => {
  const nav = page.getByRole("navigation", { name: "Destinations" }).element();
  const style = getComputedStyle(nav, "::before");

  return { left: px(style.left), right: px(style.right), opacity: Number(style.opacity) };
};

/** Every frame for `ms` after `act`, the first one included. */
const framesAfter = async (act: () => void, ms: number): Promise<Frame[]> => {
  const frames: Frame[] = [];
  const start = performance.now();

  act();

  // oxlint-disable-next-line promise/avoid-new -- requestAnimationFrame has no promise form
  await new Promise<void>((resolve) => {
    const tick = (): void => {
      frames.push(highlight());

      if (performance.now() - start < ms) {
        requestAnimationFrame(tick);
      } else {
        resolve();
      }
    };

    tick();
  });

  return frames;
};

const focus =
  (name: string): (() => void) =>
  () => {
    page.getByRole("button", { name, exact: true }).element().focus();
  };

/** The highlight's box, whatever its opacity, matches `at` within a pixel. */
const isAt = (frame: Frame, at: Frame): boolean =>
  Math.abs(frame.left - at.left) < 1 && Math.abs(frame.right - at.right) < 1;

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
