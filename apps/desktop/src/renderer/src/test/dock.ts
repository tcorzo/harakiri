/** A Dock highlight's box and opacity in one frame, read from its group's ::before. */
export interface DockFrame {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly opacity: number;
}

/** A computed length such as "5.1875px", as a number of pixels. */
const px = (length: string): number => Number(length.replace(/px$/u, ""));

/** The highlight of `dock` (an element marked `[data-dock]`) as it is drawn now. */
export const dockFrame = (dock: Element): DockFrame => {
  const style = getComputedStyle(dock, "::before");

  return {
    top: px(style.top),
    bottom: px(style.bottom),
    left: px(style.left),
    right: px(style.right),
    opacity: Number(style.opacity),
  };
};

/**
 * Every frame of `dock`'s highlight for `ms` from the start of `act`, which may be async (a key
 * pressed through the browser), so frames are read while it runs as well as after it.
 */
export const dockFramesAfter = async (
  dock: Element,
  act: () => void | Promise<void>,
  ms: number
): Promise<DockFrame[]> => {
  const frames: DockFrame[] = [];
  const start = performance.now();

  // oxlint-disable-next-line promise/avoid-new -- requestAnimationFrame has no promise form
  const sampled = new Promise<void>((resolve) => {
    const tick = (): void => {
      frames.push(dockFrame(dock));

      if (performance.now() - start < ms) {
        requestAnimationFrame(tick);
      } else {
        resolve();
      }
    };

    requestAnimationFrame(tick);
  });

  await act();
  await sampled;

  return frames;
};

/** The highlight's box, whatever its opacity, matches `at` within a pixel. */
export const isAt = (frame: DockFrame, at: DockFrame): boolean =>
  Math.abs(frame.top - at.top) < 1 &&
  Math.abs(frame.bottom - at.bottom) < 1 &&
  Math.abs(frame.left - at.left) < 1 &&
  Math.abs(frame.right - at.right) < 1;
