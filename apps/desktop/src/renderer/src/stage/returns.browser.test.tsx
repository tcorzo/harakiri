import { ItemId } from "@harakiri/jellyfin";
import { getCurrentFocusKey, useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { startSpatial, stopSpatial } from "../test/spatial";
import { useArrival, useReturns, useTitleArrival } from "./returns";

const Card = ({ focusKey = "a-card|late|1" }: { readonly focusKey?: string }) => {
  const { ref } = useFocusable<object, HTMLButtonElement>({ focusKey });

  return (
    <button ref={ref} type="button">
      {focusKey}
    </button>
  );
};

const title = ItemId.parse("0000000000000000000000000000000a");

/** A title page with Play at once and a still that arrives 200 ms after it mounts. */
const LateTitle = () => {
  useTitleArrival(title, "a-play");
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const late = setTimeout(() => {
      setShown(true);
    }, 200);

    return () => {
      clearTimeout(late);
    };
  }, []);

  return (
    <>
      <Card focusKey="a-play" />
      {shown ? <Card /> : null}
    </>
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

describe(useTitleArrival, () => {
  beforeEach(startSpatial);

  afterEach(() => {
    stopSpatial();
    useReturns.setState(useReturns.getInitialState(), true);
  });

  it("waits for the key the title page was left on", async () => {
    useReturns.getState().leaveTitle(title, "a-card|late|1");

    await render(<LateTitle />);

    await expect.poll(getCurrentFocusKey).toBe("a-card|late|1");
  });

  it("falls back once the key it was left on has not mounted for a second", async () => {
    useReturns.getState().leaveTitle(title, "a-gone");

    await render(<LateTitle />);

    await expect.poll(getCurrentFocusKey, { timeout: 3000 }).toBe("a-play");
  });

  it("focuses the fallback when the page was not left before", async () => {
    await render(<LateTitle />);

    await expect.poll(getCurrentFocusKey).toBe("a-play");
  });
});
