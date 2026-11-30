import { match } from "ts-pattern";

import { renderers } from "./model";
import type {
  ColorspaceHint,
  Downgrade,
  DowngradeReason,
  Fact,
  HdrSignalling,
  PictureSource,
  Renderer,
  Size,
} from "./model";

/** What is known about the picture path. */
export interface PictureWorld {
  /** The renderer mpv uses now; "none" once every renderer has failed. */
  readonly renderer: Renderer | "none";
  /** What the display took, once mpv has said. */
  readonly display: "unknown" | "hdr" | "sdr";
  /** How the compositor takes HDR, from the host. */
  readonly hdrSignalling: HdrSignalling;
  /** The picture and the smaller output it is scaled down to, or null while it fits. */
  readonly scaled: { readonly picture: Size; readonly output: Size } | null;
  /** What mpv did with the Dolby Vision enhancement layer on the current renderer, once it has said. */
  readonly enhancementLayer: "unknown" | "applied" | "dropped" | "none";
}

/** The compositor that takes HDR as swapchain formats needs the hint; one with colour management detects it. */
export const colorspaceHintFor = (signalling: HdrSignalling): ColorspaceHint =>
  match(signalling)
    .with("colour-management", () => "auto" as const)
    .with("swapchain-formats", () => "yes" as const)
    .exhaustive();

const sizeText = ({ width, height }: Size): string => `${width}×${height}`;

/**
 * A picture the output cannot show in full is scaled down by it, whatever the renderer. With no
 * renderer left, no picture plays, so there is nothing to scale.
 */
export const scalePlan = (picture: PictureSource | null, world: PictureWorld): Downgrade | null =>
  picture === null || world.scaled === null || world.renderer === "none"
    ? null
    : {
        leg: "picture",
        from: sizeText(world.scaled.picture),
        to: sizeText(world.scaled.output),
        reason: { kind: "scaledDown", output: world.scaled.output },
        message: `Scaled down to ${sizeText(world.scaled.output)} by the output.`,
      };

export interface PictureResult {
  readonly fact: Fact | null;
  /** The range downgrade, then the enhancement-layer one. */
  readonly downgrades: readonly Downgrade[];
}

/** The renderer to try after `renderer` fails, or "none". */
export const nextRenderer = (renderer: Renderer | "none"): Renderer | "none" => {
  if (renderer === "none") {
    return "none";
  }

  return renderers[renderers.indexOf(renderer) + 1] ?? "none";
};

/** The fact for a picture named `name` on the best path: HDR10 out, with Dolby Vision and HLG mapped to it. */
const hdrFact = (picture: PictureSource, name: string): Fact =>
  match(picture.range)
    .with("SDR", "HDR10", "HDR10+", (range): Fact => ({ text: range, state: "native" }))
    .with("HLG", "Dolby Vision", (): Fact => ({ text: `${name} mapped to HDR10`, state: "mapped" }))
    .exhaustive();

/** The fact for a picture at its best, claiming no enhancement layer until mpv shows it. */
export const bestPictureFact = (picture: PictureSource): Fact => hdrFact(picture, picture.label);

/**
 * Whether the enhancement layer reaches the picture. "unclaimed" covers a picture without one, a
 * layer mpv has not reported yet, and one with nothing to compose: the facts name none of them.
 */
type LayerFate = "applied" | "dropped" | "unclaimed";

const layerFate = (picture: PictureSource, world: PictureWorld): LayerFate => {
  if (!picture.enhancementLayer) {
    return "unclaimed";
  }

  // Only gpu-next composes the layer; the legacy renderer plays the base layer alone.
  if (world.renderer === "opengl-legacy" || world.enhancementLayer === "dropped") {
    return "dropped";
  }

  return world.enhancementLayer === "applied" ? "applied" : "unclaimed";
};

const LAYER_WORDING: Readonly<Record<LayerFate, string>> = {
  applied: " with its enhancement layer",
  dropped: " base layer",
  unclaimed: "",
};

const layerName = (picture: PictureSource, fate: LayerFate): string =>
  `${picture.label}${LAYER_WORDING[fate]}`;

/** The layer's loss on its own, on the best path, whatever else the renderer or display lowers. */
const layerDropped = (picture: PictureSource): Downgrade => ({
  leg: "picture",
  from: hdrFact(picture, layerName(picture, "applied")).text,
  to: hdrFact(picture, layerName(picture, "dropped")).text,
  reason: { kind: "enhancementLayerDropped" },
  message: `The enhancement layer did not reach the picture, so only the ${picture.label} base layer plays.`,
});

const RENDERER_NAMES: Readonly<Record<Renderer, string>> = {
  vulkan: "Vulkan",
  opengl: "OpenGL",
  "opengl-legacy": "the legacy OpenGL renderer",
};

const message = (reason: DowngradeReason, picture: PictureSource): string =>
  match(reason)
    .with(
      { kind: "displaySdr" },
      () => `The display takes SDR only, so ${picture.label} is tone-mapped to SDR.`
    )
    .with({ kind: "rendererFailed" }, ({ renderer }) =>
      renderer === "none"
        ? "No video renderer could start. The sound carries on without a picture."
        : `Vulkan could not start, so harakiri renders with ${RENDERER_NAMES[renderer]}, which cannot send HDR. ${picture.label} is tone-mapped to SDR.`
    )
    .otherwise(() => "");

/** Decides how the picture reaches the display, and why when it is less than its best. */
export const picturePlan = (picture: PictureSource | null, world: PictureWorld): PictureResult => {
  if (picture === null) {
    return { fact: null, downgrades: [] };
  }

  const best = bestPictureFact(picture);

  const lowered = (fact: Fact, reason: DowngradeReason): Downgrade => ({
    leg: "picture",
    from: best.text,
    to: fact.text,
    reason,
    message: message(reason, picture),
  });

  if (world.renderer === "none") {
    const fact: Fact = { text: "No picture", state: "mapped" };

    return { fact, downgrades: [lowered(fact, { kind: "rendererFailed", renderer: "none" })] };
  }

  const fate = layerFate(picture, world);
  const name = layerName(picture, fate);
  const layer = fate === "dropped" ? [layerDropped(picture)] : [];

  if (picture.range === "SDR") {
    return { fact: best, downgrades: layer };
  }

  const toneMapped: Fact = { text: `${name} tone-mapped to SDR`, state: "mapped" };

  // Only Vulkan hands HDR to the compositor, so any other renderer tone-maps whatever the display.
  if (world.renderer !== "vulkan") {
    return {
      fact: toneMapped,
      downgrades: [
        lowered(toneMapped, { kind: "rendererFailed", renderer: world.renderer }),
        ...layer,
      ],
    };
  }

  if (world.display === "sdr") {
    return {
      fact: toneMapped,
      downgrades: [lowered(toneMapped, { kind: "displaySdr" }), ...layer],
    };
  }

  return { fact: hdrFact(picture, name), downgrades: layer };
};
