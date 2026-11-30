import { getCurrentFocusKey, useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { startSpatial, stopSpatial } from "../test/spatial";
import { useArrival, useReturns } from "./returns";

const Card = () => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey: "a-card|late|1" });

  return (
    <button ref={ref} type="button">
      Card
    </button>
  );
};

/** A screen whose card arrives after its data: 200 ms after the screen mounts. */
const LateScreen = () => {
  useArrival("movies", "a-nothing");
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const late = setTimeout(() => {
      setShown(true);
    }, 200);

    return () => {
      clearTimeout(late);
    };
  }, []);

  return shown ? <Card /> : null;
};

describe(useArrival, () => {
  beforeEach(startSpatial);

  afterEach(() => {
    stopSpatial();
    useReturns.setState(useReturns.getInitialState(), true);
  });

  it("waits for a key that mounts late", async () => {
    useReturns.getState().leave("movies", "a-card|late|1");

    await render(<LateScreen />);

    await expect.poll(getCurrentFocusKey).toBe("a-card|late|1");
  });
});
