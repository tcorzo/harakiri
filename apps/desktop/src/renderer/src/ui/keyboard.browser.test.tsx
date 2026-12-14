import {
  FocusContext,
  getCurrentFocusKey,
  navigateByDirection,
  useFocusable,
} from "@noriginmedia/norigin-spatial-navigation";
import { delay } from "es-toolkit";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { startSpatial, stopSpatial } from "../test/spatial";
import { ListAction } from "./actions";
import { focusFirst } from "./focus";
import { EntryField, isRightEdgeKey, Keyboard, keyCapKey } from "./keyboard";

const seen = { typed: "", submitted: 0 };

/** A step's shape: a server found on the left, the field above the board on the right. */
const Step = ({
  layout,
  submits,
}: {
  readonly layout: "address" | "text";
  readonly submits: boolean;
}) => {
  const [value, setValue] = useState("ab");

  const type = (next: string): void => {
    seen.typed = next;
    setValue(next);
  };

  const { ref, focusKey } = useFocusable<object, HTMLDivElement>({
    focusKey: "page",
    trackChildren: true,
  });

  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref} className="bg-ink flex gap-16 p-16">
        <div className="w-[20rem] pt-40">
          <ListAction focusKey="found-0" label="harakiri-dev" onPress={() => {}} />
        </div>
        <div className="flex w-[64rem] flex-col gap-8">
          <EntryField
            focusKey="field"
            label="Name"
            value={value}
            masked={false}
            onChange={type}
            onSubmit={() => {
              seen.submitted += 1;
            }}
          />
          <Keyboard
            focusKey="kb"
            focusOnMount
            layout={layout}
            value={value}
            onChange={type}
            submit={submits ? { label: "Next", onPress: () => {} } : undefined}
          />
        </div>
      </div>
    </FocusContext.Provider>
  );
};

const open = async (layout: "address" | "text" = "text", submits = true): Promise<void> => {
  seen.typed = "ab";
  seen.submitted = 0;
  await render(<Step layout={layout} submits={submits} />);
  // The board opens on its first letter: q, under the figures on an address board.
  const first = layout === "text" ? keyCapKey("kb", 0, 0) : keyCapKey("kb", 1, 0);
  await expect.poll(() => getCurrentFocusKey()).toBe(first);
};

/** Each line of the board as a screen reader names its keys. */
const lines = (): string[][] =>
  [
    ...page
      .getByRole("group", { name: "On-screen keyboard" })
      .element()
      .querySelectorAll(".hg-row"),
  ].map((line) =>
    [...line.querySelectorAll("button")].map(
      (key) => key.getAttribute("aria-label") ?? key.textContent
    )
  );

/** Select on a key, as the input hub presses it. */
const select = (name: string): void => {
  const key = page.getByRole("button", { name, exact: true }).element();

  if (!(key instanceof HTMLElement)) {
    throw new TypeError(`${name} is not a key`);
  }

  key.click();
};

const press = async (direction: "up" | "down" | "left" | "right"): Promise<string> => {
  await navigateByDirection(direction);
  await delay(50);

  return getCurrentFocusKey();
};

const go = async (key: string): Promise<void> => {
  await expect.poll(() => focusFirst(key)).toBe(true);
  await delay(50);
};

describe(Keyboard, () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("sets the letters as a phone does: shorter lines centred, function keys round them", async () => {
    await open();

    expect(lines()).toStrictEqual([
      ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
      ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
      ["Shift", "z", "x", "c", "v", "b", "n", "m", "Delete"],
      ["Numbers", ",", "Space", ".", "Next"],
    ]);
  });

  it("sets no submit key on a board whose step needs none, as Search's", async () => {
    await open("text", false);

    expect(lines().at(-1)).toStrictEqual(["Numbers", ",", "Space", "."]);
  });

  it("types what Select presses: a letter, a space, and Delete takes one back", async () => {
    await open();

    select("q");
    select("Space");
    select("w");
    await expect.poll(() => seen.typed).toBe("abq w");
    select("Delete");

    await expect.poll(() => seen.typed).toBe("abq ");
  });

  it("shifts one letter, and Shift twice locks the capitals until a third press", async () => {
    await open();

    select("Shift");
    await expect.poll(lines).toContainEqual(["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"]);
    select("Q");
    await expect.poll(lines).toContainEqual(["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"]);
    select("w");
    select("Shift");
    await expect.poll(lines).toContainEqual(["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"]);
    select("Shift");
    await expect.element(page.getByRole("button", { name: "Caps lock" })).toBeVisible();
    select("E");
    select("R");
    await expect.poll(() => seen.typed).toBe("abQwER");
    select("Caps lock");

    await expect.poll(lines).toContainEqual(["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"]);
  });

  it("reaches the figures and the symbols, and comes back to the letters", async () => {
    await open();

    select("Numbers");
    await expect.poll(lines).toStrictEqual([
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
      ["-", "/", ":", ";", "(", ")", "$", "&", "@", '"'],
      ["Symbols", ".", ",", "?", "!", "'", "Delete"],
      ["Letters", "Space", "Next"],
    ]);
    select("&");
    select("Symbols");
    await expect.poll(lines).toContainEqual(["[", "]", "{", "}", "#", "%", "^", "*", "+", "="]);
    select("<");
    select("Letters");

    await expect.poll(() => seen.typed).toBe("ab&<");
    await expect.poll(lines).toContainEqual(["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"]);
  });

  it("keeps focus on the key's place when a layer key redraws the board", async () => {
    await open();
    // Shift first, so the key norigin last focused is not the place the next redraw keeps.
    await go(keyCapKey("kb", 2, 0));
    select("Shift");
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Shift");
    // Focus moved by the DOM alone (a pointer, say): norigin still has Shift.
    const numbers = page.getByRole("button", { name: "Numbers", exact: true }).element();

    if (!(numbers instanceof HTMLElement)) {
      throw new TypeError("Numbers is not a key");
    }

    numbers.focus();
    select("Numbers");
    await expect.poll(lines).toContainEqual(["Letters", "Space", "Next"]);
    // Past norigin's own restoring, which waits a moment before it acts.
    await delay(300);

    expect({
      focused: document.activeElement?.getAttribute("aria-label"),
      key: getCurrentFocusKey(),
    }).toStrictEqual({ focused: "Letters", key: keyCapKey("kb", 3, 0) });
  });

  it("keeps DOM focus on Shift through its redraw, however focus reached it", async () => {
    await open();
    const shift = page.getByRole("button", { name: "Shift", exact: true }).element();

    if (!(shift instanceof HTMLElement)) {
      throw new TypeError("Shift is not a key");
    }

    shift.focus();
    shift.click();

    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Shift");
    expect(document.activeElement?.getAttribute("aria-pressed")).toBe("true");
  });

  it("moves key by key, and leaves up to the field and left to the server found", async () => {
    await open();

    expect({
      right: await press("right"),
      down: await press("down"),
      up: [await press("up"), await press("up")],
      leftFromA: await (async () => {
        await go(keyCapKey("kb", 1, 0));

        return await press("left");
      })(),
    }).toStrictEqual({
      right: keyCapKey("kb", 0, 1),
      down: keyCapKey("kb", 1, 0),
      // "a" stands between "q" and "w" on a centred line, so Up goes back the way it came.
      up: [keyCapKey("kb", 0, 1), "field"],
      leftFromA: "found-0",
    });
  });

  it("holds focus at its right and bottom edges, where nothing lies", async () => {
    await open();
    await go(keyCapKey("kb", 1, 8));
    const right = await press("right");
    await go(keyCapKey("kb", 3, 4));

    expect({ right, down: await press("down") }).toStrictEqual({
      right: keyCapKey("kb", 1, 8),
      down: keyCapKey("kb", 3, 4),
    });
  });

  it("knows its right edge in the layer it shows", async () => {
    await open();

    const keys = [0, 1, 2, 3].flatMap((row) =>
      Array.from({ length: 10 }, (_, column) => keyCapKey("kb", row, column))
    );

    const edges = (): string[] => keys.filter((key) => isRightEdgeKey("kb", key));

    const letters = edges();

    select("Numbers");

    await expect.poll(edges).toStrictEqual(["kb-0-9", "kb-1-9", "kb-2-6", "kb-3-2"]);
    expect(letters).toStrictEqual(["kb-0-9", "kb-1-8", "kb-2-8", "kb-3-4"]);
  });

  it("sets an address board with figures first and an address's common parts whole", async () => {
    await open("address");
    select("http://");
    select(":8096");

    expect({ lines: lines(), typed: seen.typed }).toStrictEqual({
      lines: [
        ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "-"],
        ["z", "x", "c", "v", "b", "n", "m", ":", "/", "Delete"],
        ["http://", ".", ":8096", ".local", "Next"],
      ],
      typed: "abhttp://:8096",
    });
  });

  it("types a physical key pressed on a focused key, and keeps Backspace from the hub", async () => {
    const hub = vi.fn<(event: KeyboardEvent) => void>();
    window.addEventListener("keydown", hub);
    await open();
    const q = page.getByRole("button", { name: "q", exact: true }).element();

    q.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true }));
    q.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }));
    q.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    window.removeEventListener("keydown", hub);

    expect({ typed: seen.typed, hub: hub.mock.calls.map(([event]) => event.key) }).toStrictEqual({
      typed: "ax",
      // Space is Select everywhere: the hub has it, and the key types no space.
      hub: [" "],
    });
  });

  it("submits once on Enter in the field, which never reaches the hub as Select", async () => {
    const hub = vi.fn<(event: KeyboardEvent) => void>();
    window.addEventListener("keydown", hub);
    await open();

    page
      .getByRole("textbox")
      .element()
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    window.removeEventListener("keydown", hub);

    expect({ submitted: seen.submitted, hub: hub.mock.calls.length }).toStrictEqual({
      submitted: 1,
      hub: 0,
    });
  });
});
