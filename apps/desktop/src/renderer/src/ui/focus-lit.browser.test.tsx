import { delay } from "es-toolkit";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { useFocusLit } from "./focus-lit";

const Stage = () => {
  useFocusLit();

  return (
    <div data-stage="">
      <button type="button" data-af="word">
        First
      </button>
      <button type="button" data-af="word">
        Second
      </button>
    </div>
  );
};

describe("the focus mark", () => {
  it("follows DOM focus, and stays on the focused item while the window is in the background", async () => {
    await render(<Stage />);
    const first = page.getByRole("button", { name: "First" });
    const second = page.getByRole("button", { name: "Second" });

    first.element().focus();
    await expect.element(first).toHaveAttribute("data-af-lit");

    second.element().focus();
    await expect.element(second).toHaveAttribute("data-af-lit");
    await expect.element(first).not.toHaveAttribute("data-af-lit");

    window.dispatchEvent(new Event("blur"));
    // Past the mark's own timers: the focusout check and the 100 ms follow of a background window.
    await delay(250);
    await expect.element(second).toHaveAttribute("data-af-lit");
  });
});
