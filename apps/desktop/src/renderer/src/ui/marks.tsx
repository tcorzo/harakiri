import type { ReactNode } from "react";

import dolbyAtmos from "../assets/formats/dolby-atmos.svg?inline";
import dolbyDigitalPlus from "../assets/formats/dolby-digital-plus.svg?inline";
import dolbyDigital from "../assets/formats/dolby-digital.svg?inline";
import dolbyTruehd from "../assets/formats/dolby-truehd.svg?inline";
import dolbyVision from "../assets/formats/dolby-vision.svg?inline";
import dts from "../assets/formats/dts.svg?inline";
import hdr10Plus from "../assets/formats/hdr10-plus.svg?inline";
import hdr10 from "../assets/formats/hdr10.svg?inline";
import type { FormatLogo, NoteFact, NotePart } from "../data/entry";

type MarkedState = NonNullable<NoteFact["state"]>;

let cachedRem: number | undefined;

if (typeof window !== "undefined") {
  // rem follows the window height (1rem = 100vh / 67.5), so a resize is the only thing that moves it.
  window.addEventListener("resize", () => {
    cachedRem = undefined;
  });
}

/** CSS pixels per rem, read once per window size rather than once per card per render. */
export const rootRem = (): number => {
  // oxlint-disable-next-line unicorn/prefer-number-coercion -- the value is a CSS length like "16px", which Number() reads as NaN
  cachedRem ??= Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

  return cachedRem;
};

/** Device pixels per rem; rem tracks the screen height, so images are requested at the size they are shown. */
export const remPx = (): number => rootRem() * (window.devicePixelRatio || 1);

/** Each logo as a luminance mask (ink white, paper black), cropped to its ink, with its width over height. */
interface LogoArt {
  readonly url: string;
  readonly aspect: number;
  /**
   * A wordmark's descender: the share of the artwork below its letters' baseline (the "y" of
   * Dolby). A wordmark is set by its letters, so they match the cap height and sit on the baseline.
   */
  readonly descent?: number;
}

const formatLogos: Record<FormatLogo, LogoArt> = {
  "dolby-vision": { url: dolbyVision, aspect: 6.833, descent: 0.3 },
  hdr10: { url: hdr10, aspect: 2.876 },
  "hdr10-plus": { url: hdr10Plus, aspect: 3.28 },
  "dolby-atmos": { url: dolbyAtmos, aspect: 7.206, descent: 0.3 },
  "dolby-truehd": { url: dolbyTruehd, aspect: 3.993 },
  "dolby-digital-plus": { url: dolbyDigitalPlus, aspect: 2.826 },
  "dolby-digital": { url: dolbyDigital, aspect: 2.852 },
  dts: { url: dts, aspect: 2.547 },
};

/**
 * A format's logo painted in the current text colour, so it sits in the paper-on-ink palette. A
 * badge stands on the baseline a touch over the cap height, so it reads as tall as the figures
 * beside it once its own margin is counted; a wordmark's letters take the cap height and baseline.
 */
export const FormatLogoMark = ({
  logo,
  className = "",
}: {
  readonly logo: FormatLogo;
  readonly className?: string;
}) => {
  const { url, aspect, descent } = formatLogos[logo];
  const height = descent === undefined ? "1.1cap" : `calc(1cap / ${1 - descent})`;
  const drop = descent === undefined ? "0.05cap" : `calc(1cap * ${descent / (1 - descent)})`;

  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{
        height,
        translate: `0 ${drop}`,
        aspectRatio: aspect,
        maskImage: `url("${url}")`,
        maskMode: "luminance",
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
      }}
    />
  );
};

/** A fact drawn from its parts (logos and words), with the whole fact as words for assistive tech. */
export const NoteFactBody = ({ fact }: { readonly fact: NoteFact }) => {
  const parts: readonly NotePart[] = fact.parts ?? [{ text: fact.text }];

  return (
    <>
      <span aria-hidden="true" className="flex items-baseline gap-[0.5em]">
        {parts.map((part) =>
          "logo" in part ? (
            <FormatLogoMark key={part.logo} logo={part.logo} />
          ) : (
            <span key={part.text}>{part.text}</span>
          )
        )}
      </span>
      <span className="sr-only">{fact.text}</span>
    </>
  );
};

/**
 * Mapped is a half-filled square, decoded an outline: shape carries the state, not colour. A native
 * fact passes as it is and carries no mark at all.
 */
export const StateMark = ({ state }: { readonly state: MarkedState }) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className="h-[0.8em] w-[0.8em] shrink-0">
    <rect x="1" y="1" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
    {state === "mapped" ? <path d="M1 11 11 1v10Z" fill="currentColor" /> : null}
  </svg>
);

/**
 * A programme section head: paper type on ink, led by a short red tab, as a printed guide marks
 * its sections. Play stays the only red block that carries horizontal type.
 */
export const SectionHead = ({ children }: { readonly children: ReactNode }) => (
  <h2 className="text-body text-paper stretch-wide m-0 flex items-center gap-4 font-[760]">
    <span aria-hidden="true" className="bg-band block h-[1.5em] w-[0.5rem] shrink-0" />
    {children}
  </h2>
);

/**
 * The margin's section tab: the section name set upward on Harakiri Red. It is as tall as its
 * name, never a full-height rail; only Welcome runs the band the full height of the screen.
 */
export const SectionTab = ({ children }: { readonly children: ReactNode }) => (
  <div className="bg-band flex min-h-[10rem] w-[3.5rem] flex-none items-end justify-center py-4">
    <span className="text-body text-paper stretch-wide rotate-180 font-[760] whitespace-nowrap [writing-mode:vertical-rl]">
      {children}
    </span>
  </div>
);

/**
 * A problem, said in words after a Torch Amber square the height of a capital, so it reads from the
 * couch. Every problem on screen goes through here; red never marks one.
 */
export const Notice = ({
  children,
  className = "",
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) => (
  <p
    role="alert"
    className={`text-body text-paper m-0 flex items-start gap-4 font-[560] ${className}`}
  >
    <span aria-hidden="true" className="bg-alert mt-[0.38em] block size-[0.75em] shrink-0" />
    <span>{children}</span>
  </p>
);
