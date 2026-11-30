import { useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { useInputHub } from "../input/hub";
import { expectPaths } from "./dpad";
import { startSpatial, stopSpatial } from "./spatial";

const Cell = ({ focusKey }: { readonly focusKey: string }) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey });

  return (
    <button ref={ref} type="button" className="h-40 w-60">
      {focusKey}
    </button>
  );
};

/** Two rows of two, driven through the input hub. */
const Grid = () => {
  useInputHub();

  return (
    <div className="grid w-max grid-cols-2 gap-10">
      <Cell focusKey="g-00" />
      <Cell focusKey="g-01" />
      <Cell focusKey="g-10" />
      <Cell focusKey="g-11" />
    </div>
  );
};

describe(expectPaths, () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("walks each path from its start and checks where the last press lands", async () => {
    await render(<Grid />);

    await expectPaths([
      { from: "g-00", press: ["right"], lands: "g-01" },
      { from: "g-00", press: ["down", "right"], lands: "g-11" },
      { from: "g-11", press: ["up"], lands: "g-01" },
    ]);
  });

  it("names the key focus actually landed on when a path is wrong", async () => {
    await render(<Grid />);

    await expect(expectPaths([{ from: "g-00", press: ["right"], lands: "g-10" }])).rejects.toThrow(
      "landed on g-01"
    );
  });
});
