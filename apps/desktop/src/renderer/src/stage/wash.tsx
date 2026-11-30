import type { ServerUrl } from "@harakiri/jellyfin";
import { noop } from "es-toolkit";
import { createContext, useContext, useEffect, useState } from "react";
import type { RefObject } from "react";

import { imageUrl } from "../data/entry";
import type { ImageRef } from "../data/entry";

/** A backdrop's URL, sized to the screen's pixels and never past 4K. */
export const backdropUrl = (server: ServerUrl, image: ImageRef): string =>
  imageUrl(server, image, Math.min(3840, window.screen.width * (window.devicePixelRatio || 1)));

/*
 * The stage's picture: the backdrop, the ink field under the type, and the top wash under the top
 * line.
 *
 * The top line (crane, Movies, search, Shows, cog) stands on whatever picture is behind it, so the
 * wash under it is measured, not fixed. The backdrop the screen shows is drawn small into a canvas,
 * the pixels under each top-line item are read, and the wash takes the strength that holds Dim
 * Paper at 7:1 over the brightest of them. The strength is `--stage-wash` on the stage root, a
 * registered number that eases on the re-light's 900ms curtain. When the picture cannot be read (a
 * server that sends no CORS headers taints the canvas), the wash goes to its worst-case strength.
 */

/** The class on every item of the top line: the wash is measured under each. */
export const topLineItemClass = "stage-top-item";

/** The screen's backdrop, told to the stage layout so the top wash can be measured against it. */
const BackdropReport = createContext<(url: string | null) => void>(noop);

export const BackdropReportProvider = BackdropReport.Provider;

/** Tells the stage layout which backdrop is on screen, and that there is none once it unmounts. */
const useReportBackdrop = (url: string | null): void => {
  const report = useContext(BackdropReport);

  useEffect(() => {
    report(url);

    return () => {
      report(null);
    };
  }, [report, url]);
};

/**
 * The screen's backdrop, the one way a screen shows one: it cross-fades from the previous picture
 * to the new one, and tells the stage layout which it shows, so the top wash is measured against it.
 */
export const Backdrop = ({ url }: { readonly url: string | null }) => {
  const [layers, setLayers] = useState<readonly (string | null)[]>([url]);

  useReportBackdrop(url);

  if (layers.at(-1) !== url) {
    setLayers([layers.at(-1) ?? null, url]);
  }

  return (
    <div aria-hidden="true" className="bg-ink absolute inset-0 overflow-hidden">
      {layers.map((layer, i) =>
        layer === null ? null : (
          <img
            key={layer}
            alt=""
            src={layer}
            decoding="async"
            fetchPriority={i === layers.length - 1 ? "high" : "auto"}
            className={`absolute inset-0 h-full w-full object-cover object-top ${
              i === layers.length - 1 && layers.length > 1 ? "animate-relight" : ""
            }`}
          />
        )
      )}
    </div>
  );
};

/**
 * The programme-ink field under the type: deep over rows and title pages, light and low on the carousel.
 * It has no top band of its own: the measured top wash is the only ink under the top line.
 */
export const InkField = ({ deep }: { readonly deep: boolean }) => (
  <div
    aria-hidden="true"
    className="ease-curtain absolute inset-0 transition-opacity duration-700"
    style={{
      background: deep
        ? "linear-gradient(to top, var(--color-ink) 0%, var(--color-ink) 35%, color-mix(in oklch, var(--color-ink) 85%, transparent) 50%, color-mix(in oklch, var(--color-ink) 45%, transparent) 72%, color-mix(in oklch, var(--color-ink) 15%, transparent) 100%), linear-gradient(to right, color-mix(in oklch, var(--color-ink) 85%, transparent) 0%, transparent 60%)"
        : "linear-gradient(to top, var(--color-ink) 0%, var(--color-ink) 14%, color-mix(in oklch, var(--color-ink) 78%, transparent) 26%, color-mix(in oklch, var(--color-ink) 38%, transparent) 38%, transparent 50%), linear-gradient(to right, color-mix(in oklch, var(--color-ink) 60%, transparent) 0%, transparent 48%)",
    }}
  />
);

/** The measured ink under the top line. Its strength is `--stage-wash`, set on the stage root. */
export const TopWash = () => <div aria-hidden="true" className="stage-top-wash" />;

// ---------------------------------------------------------------------------------------------
// Measuring the backdrop under the top line
// ---------------------------------------------------------------------------------------------

/** Ink and Dim Paper in gamma-encoded sRGB, the space the browser composites the wash in. */
const ink = [0.0392, 0.0252, 0.0212] as const;

/** Relative luminance of Dim Paper, the dimmest ink on the top line (a destination you are not in). */
const dimPaperY = 0.511;

/** 7:1 with a little margin, so antialiased edges and a stray bright pixel still hold AAA. */
const target = 7.4;

/** The quietest the wash goes: a dark picture still gets a breath of ink, so the line sits the same. */
const floor = 0.3;

/** The wash when the picture cannot be read: enough for a white wall under the line. */
const worstWash = 0.9;
const ceiling = 0.94;

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

const luminance = (r: number, g: number, b: number): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

const contrastOver = (pixel: readonly number[], alpha: number): number => {
  const [r = 0, g = 0, b = 0] = pixel.map((c, i) => alpha * (ink[i] ?? 0) + (1 - alpha) * c);

  return (dimPaperY + 0.05) / (luminance(r, g, b) + 0.05);
};

/** The least wash that holds Dim Paper at the target over this pixel. */
const washFor = (pixel: readonly number[]): number => {
  if (contrastOver(pixel, floor) >= target) {
    return floor;
  }

  let low = floor;
  let high = 1;

  for (let step = 0; step < 14; step += 1) {
    const mid = (low + high) / 2;

    if (contrastOver(pixel, mid) >= target) {
      high = mid;
    } else {
      low = mid;
    }
  }

  return Math.min(ceiling, high);
};

const loadForReading = async (url: string): Promise<HTMLImageElement> =>
  // oxlint-disable-next-line promise/avoid-new -- an image load has no promise form in the DOM lib
  await new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.addEventListener("load", () => {
      resolve(image);
    });
    image.addEventListener("error", () => {
      reject(new Error("the backdrop could not be read"));
    });

    // A server image is read small: the sample is 160 pixels wide.
    try {
      const small = new URL(url, window.location.href);

      if (small.searchParams.has("maxWidth")) {
        small.searchParams.set("maxWidth", "320");
      }

      image.src = small.href;
    } catch {
      image.src = url;
    }
  });

/**
 * The wash the backdrop needs under the given rects (viewport pixels). The image is drawn as the
 * Backdrop draws it, cover and anchored to the top, and the brightest pixels under the rects decide:
 * the 97th percentile, so one bright speck does not darken the whole line.
 */
const measure = async (url: string, rects: readonly DOMRect[]): Promise<number> => {
  const image = await loadForReading(url);
  const width = 160;
  const scale = width / window.innerWidth;
  const height = Math.round(window.innerHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (context === null || image.naturalWidth === 0) {
    return worstWash;
  }

  const cover = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const drawn = image.naturalWidth * cover;
  context.fillStyle = "rgb(10 6 5)";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, (width - drawn) / 2, 0, drawn, image.naturalHeight * cover);
  // Throws on a tainted canvas: the caller falls back to the worst case.
  const { data } = context.getImageData(0, 0, width, height);
  const pixels: (readonly [number, number, number, number])[] = [];

  for (const rect of rects) {
    const x0 = Math.max(0, Math.floor(rect.left * scale));
    const x1 = Math.min(width, Math.ceil(rect.right * scale));
    const y0 = Math.max(0, Math.floor(rect.top * scale));
    const y1 = Math.min(height, Math.ceil(rect.bottom * scale));

    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const at = (y * width + x) * 4;
        const r = (data[at] ?? 0) / 255;
        const g = (data[at + 1] ?? 0) / 255;
        const b = (data[at + 2] ?? 0) / 255;
        pixels.push([r, g, b, luminance(r, g, b)]);
      }
    }
  }

  if (pixels.length === 0) {
    return worstWash;
  }

  pixels.sort((a, b) => a[3] - b[3]);
  const bright = pixels[Math.min(pixels.length - 1, Math.floor(pixels.length * 0.97))];

  return bright === undefined ? worstWash : washFor(bright);
};

/**
 * The top wash for the backdrop on screen, measured under every item in `line`. No picture is the
 * bare ink, so the floor. Until a new picture is read the wash holds its last strength, so a
 * re-light never flashes the line.
 */
export const useTopWash = (url: string | null, line: RefObject<HTMLElement | null>): number => {
  const [wash, setWash] = useState(url === null ? floor : worstWash);

  if (url === null && wash !== floor) {
    setWash(floor);
  }

  useEffect(() => {
    let live = true;

    const read = async (picture: string): Promise<void> => {
      const items = line.current?.querySelectorAll(`.${topLineItemClass}`) ?? [];
      const rects = [...items].map((item) => item.getBoundingClientRect());
      const next = await measure(picture, rects).catch(() => worstWash);

      if (live) {
        setWash(next);
      }
    };

    if (url !== null) {
      void read(url);
    }

    return () => {
      live = false;
    };
  }, [url, line]);

  return wash;
};

/** The soft halo behind the top line's type: off until the wash nears its ceiling. */
export const haloFor = (wash: number): number => Math.max(0, Math.min(1, (wash - 0.72) / 0.18));
