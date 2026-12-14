import { ItemId } from "@harakiri/jellyfin";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { activity, touch } from "../input/activity";
import { resetReturns, useReturns } from "../stage/returns";
import { carouselHoldMs, carouselSettleMs, settled, stepCarousel, useCarousel } from "./carousel";

/** A film's id from one hex digit, so `film("c")` reads as the third film. */
const film = (digit: string): ItemId => ItemId.parse(digit.repeat(32));

const films = (count: number): ItemId[] =>
  Array.from({ length: count }, (_, i) => film(i.toString(16)));

const stubReducedMotion = (reduce: boolean): void => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query === "(prefers-reduced-motion: reduce)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

describe("the carousel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });

  afterEach(() => {
    activity.setState({ at: 0 });
    resetReturns();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("the hold is 8 seconds and the tick before it changes nothing", () => {
    const start = { index: 0, since: 0, changedAt: 0 };
    expect(stepCarousel(start, { type: "tick", now: 7999, count: 5, auto: true })).toBe(start);
    expect(stepCarousel(start, { type: "tick", now: 8000, count: 5, auto: true })).toStrictEqual({
      index: 1,
      since: 8000,
      changedAt: 8000,
    });
  });

  it("the last film wraps to the first, and Next works even without auto-advance", () => {
    expect(
      stepCarousel(
        { index: 4, since: 0, changedAt: 0 },
        { type: "tick", now: 8000, count: 5, auto: true }
      )
    ).toStrictEqual({
      index: 0,
      since: 8000,
      changedAt: 8000,
    });
    expect(
      stepCarousel({ index: 2, since: 0, changedAt: 0 }, { type: "next", now: 50, count: 3 })
    ).toStrictEqual({
      index: 0,
      since: 50,
      changedAt: 50,
    });
    expect(
      stepCarousel(
        { index: 0, since: 0, changedAt: 0 },
        { type: "tick", now: 99_000, count: 5, auto: false }
      )
    ).toStrictEqual({
      index: 0,
      since: 0,
      changedAt: 0,
    });
  });

  it("a single featured film never advances", () => {
    expect(
      stepCarousel({ index: 0, since: 0, changedAt: 0 }, { type: "next", now: 9, count: 1 })
    ).toStrictEqual({
      index: 0,
      since: 0,
      changedAt: 0,
    });
  });

  it("the hook advances one film per hold while the stage holds focus", () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useCarousel(films(3), true));
    expect(result.current.index).toBe(0);
    expect(result.current.auto).toBe(true);
    act(() => {
      vi.advanceTimersByTime(carouselHoldMs);
    });
    expect(result.current.index).toBe(1);
    act(() => {
      vi.advanceTimersByTime(carouselHoldMs);
    });
    expect(result.current.index).toBe(2);
  });

  it("reduced motion holds the first film however long it waits, but Next still moves on", () => {
    stubReducedMotion(true);
    const { result } = renderHook(() => useCarousel(films(3), true));
    expect(result.current.auto).toBe(false);
    act(() => {
      vi.advanceTimersByTime(carouselHoldMs * 5);
    });
    expect(result.current.index).toBe(0);
    act(() => {
      result.current.next();
    });
    expect(result.current.index).toBe(1);
  });

  it("the carousel stops advancing while focus is down in the rows", () => {
    stubReducedMotion(false);

    const { result, rerender } = renderHook(({ holding }) => useCarousel(films(3), holding), {
      initialProps: { holding: false },
    });

    act(() => {
      vi.advanceTimersByTime(carouselHoldMs * 3);
    });
    expect(result.current.index).toBe(0);
    rerender({ holding: true });
    act(() => {
      vi.advanceTimersByTime(carouselHoldMs - 1);
    });
    expect(result.current.index).toBe(0);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.index).toBe(1);
  });

  it("moving between Play and Details leaves the hold running", () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useCarousel(films(3), true));
    act(() => {
      vi.advanceTimersByTime(carouselHoldMs - 1000);
      touch();
    });
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(result.current.index).toBe(0);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.index).toBe(1);
  });

  it("choosing a film shows it at once and starts its own hold", () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useCarousel(films(4), true));
    act(() => {
      vi.advanceTimersByTime(5000);
      result.current.select(2);
    });
    expect(result.current.index).toBe(2);
    // Chosen, not changed on its own: Play right after it plays.
    expect(result.current.settled()).toBe(true);
    act(() => {
      vi.advanceTimersByTime(carouselHoldMs - 1);
    });
    expect(result.current.index).toBe(2);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.index).toBe(3);
  });

  it("choosing the film already on stage keeps its hold where it was", () => {
    const start = { index: 1, since: 100, changedAt: 0 };
    expect(stepCarousel(start, { type: "select", now: 5000, index: 1, count: 3 })).toBe(start);
    expect(stepCarousel(start, { type: "select", now: 5000, index: 3, count: 3 })).toStrictEqual({
      index: 0,
      since: 5000,
      changedAt: 0,
    });
  });

  it("the Play gate follows the last film change, not the last press", () => {
    const changed = stepCarousel(
      { index: 0, since: 0, changedAt: 0 },
      { type: "next", now: 10_000, count: 3 }
    );

    expect(settled(changed, 10_000 + carouselSettleMs - 1)).toBe(false);
    expect(settled(changed, 10_000 + carouselSettleMs)).toBe(true);
    // Coming back to the stage restarts the hold but is no film change, so Play right after it plays.
    const pressed = stepCarousel(changed, { type: "restart", now: 30_000 });
    expect(pressed).toStrictEqual({ index: 1, since: 30_000, changedAt: 10_000 });
    expect(settled(pressed, 30_001)).toBe(true);
  });

  it("Play pressed right after any other press is not dropped", () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useCarousel(films(3), true));
    act(() => {
      vi.advanceTimersByTime(5000);
      touch();
    });
    expect(result.current.settled()).toBe(true);
    act(() => {
      result.current.next();
    });
    expect(result.current.settled()).toBe(false);
    act(() => {
      vi.advanceTimersByTime(carouselSettleMs);
    });
    expect(result.current.settled()).toBe(true);
  });

  it("returning to the library resumes the film that was on stage", () => {
    stubReducedMotion(true);
    const first = renderHook(() => useCarousel(films(4), true));
    act(() => {
      first.result.current.next();
      first.result.current.next();
    });
    expect(first.result.current.index).toBe(2);
    first.unmount();

    const again = renderHook(() => useCarousel(films(4), true));
    expect(again.result.current.index).toBe(2);
    expect(again.result.current.settled()).toBe(true);
  });

  it("the resumed film is found by id after the shuffled list comes back in another order", () => {
    stubReducedMotion(true);
    const first = renderHook(() => useCarousel([film("a"), film("b"), film("c"), film("d")], true));
    act(() => {
      first.result.current.next();
      first.result.current.next();
    });
    expect(useReturns.getState().carouselFilm).toBe(film("c"));
    first.unmount();

    const again = renderHook(() => useCarousel([film("d"), film("c"), film("b"), film("a")], true));
    expect(again.result.current.index).toBe(1);
  });

  it("a timer that fires a moment before the hold is up still advances the film", () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useCarousel(films(3), true));
    // Timers run on their own clock: shifting Date back makes the 8 s timer fire 5 ms early.
    vi.setSystemTime(Date.now() - 5);
    act(() => {
      vi.advanceTimersByTime(carouselHoldMs);
    });
    expect(result.current.index).toBe(0);
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(result.current.index).toBe(1);
  });
});
