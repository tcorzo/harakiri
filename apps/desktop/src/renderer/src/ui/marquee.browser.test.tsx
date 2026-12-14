import { delay } from "es-toolkit";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { useFocusLit } from "./focus-lit";
import { CheckCircleMark } from "./glyphs";
import { MarqueeLine } from "./marquee";

import "./stage.css";

const long = "The Story of the South African Quaalude, and Everything After It";

/** A card's title line in small: the title, then the seen mark after it. */
const Card = ({ title }: { readonly title: string }) => {
  useFocusLit();

  return (
    <div data-stage="">
      <button type="button" data-af="pic" aria-label={title} style={{ width: "20rem" }}>
        <span className="flex items-baseline gap-3">
          <MarqueeLine text={title} className="af-label text-body" />
          <CheckCircleMark className="shrink-0" />
        </span>
      </button>
    </div>
  );
};

const card = (title: string): HTMLElement | SVGElement =>
  page.getByRole("button", { name: title }).element();

const running = (title: string): boolean =>
  [...card(title).querySelectorAll(".af-marquee > span")].some(
    (span) => getComputedStyle(span).animationName !== "none"
  );

const markInside = (title: string): boolean => {
  const mark = card(title).querySelector("svg")?.getBoundingClientRect();

  return mark !== undefined && mark.right <= card(title).getBoundingClientRect().right;
};

describe(MarqueeLine, () => {
  it("scrolls a title too long for its card round while the card is lit, and keeps the mark in view", async () => {
    await render(<Card title={long} />);
    // Measured once the face is in: the line knows it overruns when it draws its copy.
    await expect.poll(() => card(long).querySelectorAll(".af-marquee > span").length).toBe(2);
    const resting = { running: running(long), markInside: markInside(long) };

    card(long).focus();
    await expect.poll(() => running(long)).toBe(true);

    expect({ resting, markInside: markInside(long) }).toStrictEqual({
      resting: { running: false, markInside: true },
      markInside: true,
    });
  });

  it("leaves a title that fits where it is", async () => {
    await render(<Card title="Pilot" />);
    card("Pilot").focus();
    await expect.poll(() => Object.hasOwn(card("Pilot").dataset, "afLit")).toBe(true);
    await delay(100);

    expect(running("Pilot")).toBe(false);
  });

  it("says the title once to a screen reader", async () => {
    await render(<Card title={long} />);
    card(long).focus();
    await expect.poll(() => running(long)).toBe(true);

    const said = [...card(long).querySelectorAll(".af-marquee > span:not([aria-hidden])")].map(
      (span) => span.textContent
    );

    expect(said).toStrictEqual([long]);
  });
});
