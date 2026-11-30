import { describe, expect, it } from "vitest";

import { fidelityView, observe, startFidelity } from "./engine";
import type { FidelityStart } from "./engine";
import type { AudioOutput, Observation, PictureSource, SoundSource } from "./model";

const dvP5: PictureSource = {
  range: "Dolby Vision",
  label: "Dolby Vision",
  enhancementLayer: false,
};

const dvP7: PictureSource = {
  range: "Dolby Vision",
  label: "Dolby Vision",
  enhancementLayer: true,
};

const hdr10: PictureSource = { range: "HDR10", label: "HDR10", enhancementLayer: false };
const sdr: PictureSource = { range: "SDR", label: "SDR", enhancementLayer: false };
const eac3: SoundSource = { carriage: "eac3", label: "E-AC3 5.1" };
const dtsHd: SoundSource = { carriage: "dts-hd", label: "DTS-HD MA 7.1" };
const dts: SoundSource = { carriage: "dts", label: "DTS 5.1" };
const flac: SoundSource = { carriage: "decode", label: "FLAC 2.0" };

const usbInterface: AudioOutput = { kind: "known", name: "USB interface", bitstream: [] };

const receiver: AudioOutput = {
  kind: "known",
  name: "AV receiver",
  bitstream: ["ac3", "eac3", "dts", "dts-hd", "truehd"],
};

const start = (overrides: Partial<FidelityStart> = {}) =>
  startFidelity({
    picture: dvP5,
    sound: eac3,
    delivery: { kind: "direct" },
    output: receiver,
    hdrSignalling: "colour-management",
    ...overrides,
  });

const run = (initial: ReturnType<typeof startFidelity>, ...observations: Observation[]) => {
  let state = initial;
  const actions = [];

  for (const observation of observations) {
    const step = observe(state, observation);
    ({ state } = step);
    actions.push(...step.actions);
  }

  return { view: fidelityView(state), actions };
};

describe("sound", () => {
  it("a receiver that takes the codec gets the bitstream, and nothing is downgraded", () => {
    const view = fidelityView(start());
    expect(view.bitstream).toStrictEqual(["ac3", "eac3", "dts", "dts-hd", "truehd"]);
    expect(view.facts).toStrictEqual([
      { text: "Dolby Vision mapped to HDR10", state: "mapped" },
      { text: "E-AC3 5.1 bitstream", state: "native" },
    ]);
    expect(view.downgrades).toStrictEqual([]);
  });

  it("an analog output that takes only PCM decodes the track, and says why", () => {
    const view = fidelityView(start({ output: usbInterface }));
    expect(view.bitstream).toStrictEqual([]);
    expect(view.facts[1]).toStrictEqual({ text: "E-AC3 5.1 decoded to PCM", state: "decoded" });
    expect(view.downgrades).toStrictEqual([
      {
        leg: "sound",
        from: "E-AC3 5.1 bitstream",
        to: "E-AC3 5.1 decoded to PCM",
        reason: { kind: "outputRefuses", output: "USB interface" },
        message: "USB interface does not take E-AC3 5.1 as a bitstream, so harakiri decodes it.",
      },
    ]);
  });

  it("an output that cannot be read decodes rather than risk a silent bitstream", () => {
    const view = fidelityView(start({ output: { kind: "unknown", detail: "pactl not found" } }));
    expect(view.bitstream).toStrictEqual([]);
    expect(view.downgrades.map((d) => d.reason)).toStrictEqual([
      { kind: "outputUnknown", detail: "pactl not found" },
    ]);
  });

  it("a DTS-HD track on an output with plain DTS only is decoded, never cut to the lossy core", () => {
    const oldReceiver: AudioOutput = { kind: "known", name: "Old AVR", bitstream: ["ac3", "dts"] };
    expect(fidelityView(start({ sound: dtsHd, output: oldReceiver })).bitstream).toStrictEqual([
      "ac3",
    ]);
    expect(fidelityView(start({ sound: dts, output: oldReceiver })).bitstream).toStrictEqual([
      "ac3",
      "dts",
    ]);
  });

  it("a format that cannot be bitstreamed is decoded on any output and is no downgrade", () => {
    const view = fidelityView(start({ sound: flac }));
    expect(view.facts[1]).toStrictEqual({ text: "FLAC 2.0 decoded to PCM", state: "decoded" });
    expect(view.downgrades).toStrictEqual([]);
  });

  it("a bitstream the output stops taking steps down to decoding, then to no sound", () => {
    const failed = run(start(), { kind: "audioOutputFailed" });
    expect(failed.actions).toStrictEqual([{ kind: "setBitstream", codecs: [] }]);
    expect(failed.view.facts[1]).toStrictEqual({
      text: "E-AC3 5.1 decoded to PCM",
      state: "decoded",
    });
    expect(failed.view.downgrades[0]?.message).toBe(
      "AV receiver stopped taking the E-AC3 5.1 bitstream, so harakiri decodes it."
    );

    const silent = run(start(), { kind: "audioOutputFailed" }, { kind: "audioOutputFailed" });
    expect(silent.view.facts[1]).toStrictEqual({ text: "No sound", state: "decoded" });
    expect(silent.view.downgrades[0]?.message).toBe(
      "AV receiver stopped playing sound. The picture carries on without it."
    );
  });

  it("after the output broke, a newly chosen track is decoded too", () => {
    const { view, actions } = run(
      start(),
      { kind: "audioOutputFailed" },
      { kind: "soundTrack", sound: dtsHd }
    );

    expect(actions).toStrictEqual([{ kind: "setBitstream", codecs: [] }]);
    expect(view.facts[1]).toStrictEqual({ text: "DTS-HD MA 7.1 decoded to PCM", state: "decoded" });
  });
});

describe("picture", () => {
  it("an HDR display shows HDR10 as it is", () => {
    expect(fidelityView(start({ picture: hdr10 })).facts[0]).toStrictEqual({
      text: "HDR10",
      state: "native",
    });
    const shown = run(start({ picture: hdr10 }), { kind: "displayTarget", hdr: true });
    expect(shown.view.downgrades).toStrictEqual([]);
  });

  it("an SDR display tone-maps HDR, and says why", () => {
    const { view } = run(start(), { kind: "displayTarget", hdr: false });
    expect(view.facts[0]).toStrictEqual({
      text: "Dolby Vision tone-mapped to SDR",
      state: "mapped",
    });
    expect(view.downgrades).toStrictEqual([
      {
        leg: "picture",
        from: "Dolby Vision mapped to HDR10",
        to: "Dolby Vision tone-mapped to SDR",
        reason: { kind: "displaySdr" },
        message: "The display takes SDR only, so Dolby Vision is tone-mapped to SDR.",
      },
    ]);
  });

  it("a failed Vulkan steps down to OpenGL, then legacy OpenGL, then no picture", () => {
    const once = run(start(), { kind: "rendererFailed" });
    expect(once.actions).toStrictEqual([{ kind: "setRenderer", renderer: "opengl" }]);
    expect(once.view.downgrades[0]?.message).toBe(
      "Vulkan could not start, so harakiri renders with OpenGL, which cannot send HDR. Dolby Vision is tone-mapped to SDR."
    );

    const all = run(
      start(),
      { kind: "rendererFailed" },
      { kind: "rendererFailed" },
      { kind: "rendererFailed" }
    );

    expect(all.actions).toStrictEqual([
      { kind: "setRenderer", renderer: "opengl" },
      { kind: "setRenderer", renderer: "opengl-legacy" },
    ]);
    expect(all.view.renderer).toBe("none");
    expect(all.view.facts[0]).toStrictEqual({ text: "No picture", state: "mapped" });
  });

  it("an SDR picture loses nothing on OpenGL", () => {
    const { view } = run(start({ picture: sdr }), { kind: "rendererFailed" });
    expect(view.facts[0]).toStrictEqual({ text: "SDR", state: "native" });
    expect(view.downgrades).toStrictEqual([]);
  });

  it("a colour-management compositor gets the auto hint", () => {
    expect(fidelityView(start({ hdrSignalling: "colour-management" })).colorspaceHint).toBe("auto");
  });

  it("a swapchain-format compositor gets the yes hint, and keeps it after a renderer step-down", () => {
    expect(fidelityView(start({ hdrSignalling: "swapchain-formats" })).colorspaceHint).toBe("yes");

    const { view } = run(start({ hdrSignalling: "swapchain-formats" }), {
      kind: "rendererFailed",
    });

    expect(view.colorspaceHint).toBe("yes");
  });

  it("swapchain formats with HDR off is reported as an SDR display", () => {
    const { view } = run(start({ hdrSignalling: "swapchain-formats", picture: hdr10 }), {
      kind: "displayTarget",
      hdr: false,
    });

    expect(view.downgrades[0]?.message).toBe(
      "The display takes SDR only, so HDR10 is tone-mapped to SDR."
    );
  });
});

describe("enhancement layer", () => {
  const hdrDisplay: Observation = { kind: "displayTarget", hdr: true };

  const dropped = {
    leg: "picture",
    from: "Dolby Vision with its enhancement layer mapped to HDR10",
    to: "Dolby Vision base layer mapped to HDR10",
    reason: { kind: "enhancementLayerDropped" },
    message:
      "The enhancement layer did not reach the picture, so only the Dolby Vision base layer plays.",
  } as const;

  it("the layer is not claimed until mpv shows it", () => {
    const { view } = run(start({ picture: dvP7 }), hdrDisplay);
    expect(view.facts[0]).toStrictEqual({ text: "Dolby Vision mapped to HDR10", state: "mapped" });
    expect(view.downgrades).toStrictEqual([]);
  });

  it("an applied layer is in the fact", () => {
    const { view } = run(start({ picture: dvP7 }), hdrDisplay, {
      kind: "enhancementLayer",
      layer: "applied",
    });

    expect(view.facts[0]).toStrictEqual({
      text: "Dolby Vision with its enhancement layer mapped to HDR10",
      state: "mapped",
    });
    expect(view.downgrades).toStrictEqual([]);
  });

  it("a dropped layer is a downgrade", () => {
    const { view } = run(start({ picture: dvP7 }), hdrDisplay, {
      kind: "enhancementLayer",
      layer: "dropped",
    });

    expect(view.facts[0]).toStrictEqual({
      text: "Dolby Vision base layer mapped to HDR10",
      state: "mapped",
    });
    expect(view.downgrades).toStrictEqual([dropped]);
  });

  it("no layer to apply is not a downgrade", () => {
    const { view } = run(start({ picture: dvP7 }), hdrDisplay, {
      kind: "enhancementLayer",
      layer: "none",
    });

    expect(view.facts[0]).toStrictEqual({ text: "Dolby Vision mapped to HDR10", state: "mapped" });
    expect(view.downgrades).toStrictEqual([]);
  });

  it("the legacy renderer drops the layer", () => {
    const { view } = run(
      start({ picture: dvP7 }),
      { kind: "rendererFailed" },
      { kind: "rendererFailed" }
    );

    expect(view.renderer).toBe("opengl-legacy");
    expect(view.facts[0]).toStrictEqual({
      text: "Dolby Vision base layer tone-mapped to SDR",
      state: "mapped",
    });
    expect(view.downgrades).toStrictEqual([
      {
        leg: "picture",
        from: "Dolby Vision mapped to HDR10",
        to: "Dolby Vision base layer tone-mapped to SDR",
        reason: { kind: "rendererFailed", renderer: "opengl-legacy" },
        message:
          "Vulkan could not start, so harakiri renders with the legacy OpenGL renderer, which cannot send HDR. Dolby Vision is tone-mapped to SDR.",
      },
      dropped,
    ]);
  });

  it("a picture without a layer ignores enhancement-layer observations", () => {
    for (const picture of [hdr10, dvP5]) {
      const before = run(start({ picture }), hdrDisplay).view;

      const after = run(start({ picture }), hdrDisplay, {
        kind: "enhancementLayer",
        layer: "dropped",
      }).view;

      expect([after.facts, after.downgrades]).toStrictEqual([before.facts, before.downgrades]);
    }
  });

  it("a step-down forgets what the old renderer composed", () => {
    const { view } = run(
      start({ picture: dvP7 }),
      hdrDisplay,
      { kind: "enhancementLayer", layer: "applied" },
      { kind: "rendererFailed" }
    );

    expect(view.renderer).toBe("opengl");
    expect(view.facts[0]).toStrictEqual({
      text: "Dolby Vision tone-mapped to SDR",
      state: "mapped",
    });
    expect(view.downgrades.map(({ reason }) => reason)).toStrictEqual([
      { kind: "rendererFailed", renderer: "opengl" },
    ]);
  });

  it("an applied layer keeps its wording when tone-mapped", () => {
    const { view } = run(
      start({ picture: dvP7 }),
      { kind: "displayTarget", hdr: false },
      { kind: "enhancementLayer", layer: "applied" }
    );

    expect(view.facts[0]).toStrictEqual({
      text: "Dolby Vision with its enhancement layer tone-mapped to SDR",
      state: "mapped",
    });
  });
});

describe("output size", () => {
  const output1080 = { width: 1920, height: 1080 };
  const output4k = { width: 3840, height: 2160 };

  it("a 4K picture on a 1080p output is reported as scaled down", () => {
    const { view } = run(
      start({ picture: hdr10 }),
      { kind: "displayTarget", hdr: true },
      { kind: "outputSize", output: output1080, picture: output4k }
    );

    expect(view.downgrades).toStrictEqual([
      {
        leg: "picture",
        from: "3840×2160",
        to: "1920×1080",
        reason: { kind: "scaledDown", output: output1080 },
        message: "Scaled down to 1920×1080 by the output.",
      },
    ]);
  });

  it("with no renderer left, no picture plays, so nothing is reported as scaled down", () => {
    const { view } = run(
      start({ picture: hdr10 }),
      { kind: "outputSize", output: output1080, picture: output4k },
      { kind: "rendererFailed" },
      { kind: "rendererFailed" },
      { kind: "rendererFailed" }
    );

    expect(view.renderer).toBe("none");
    expect(view.downgrades.map(({ reason }) => reason.kind)).not.toContain("scaledDown");
  });

  it("a letterboxed film that fits its output is not scaled down", () => {
    const { view } = run(
      start({ picture: hdr10 }),
      { kind: "displayTarget", hdr: true },
      { kind: "outputSize", output: output4k, picture: { width: 3840, height: 1608 } }
    );

    expect(view.downgrades).toStrictEqual([]);
  });

  it("an output that grows back clears the downgrade", () => {
    const { view } = run(
      start({ picture: hdr10 }),
      { kind: "displayTarget", hdr: true },
      { kind: "outputSize", output: output1080, picture: output4k },
      { kind: "outputSize", output: output4k, picture: output4k }
    );

    expect(view.downgrades).toStrictEqual([]);
  });
});

describe("delivery", () => {
  it("a server transcode is reported leg by leg with the server's reasons", () => {
    const view = fidelityView(
      start({
        delivery: {
          kind: "transcode",
          reasons: ["HDR format not supported"],
          picture: sdr,
          sound: { carriage: "decode", label: "AAC 5.1" },
        },
      })
    );

    expect(view.facts).toStrictEqual([
      { text: "SDR", state: "native" },
      { text: "AAC 5.1 decoded to PCM", state: "decoded" },
    ]);
    expect(view.downgrades.map((d) => d.message)).toStrictEqual([
      "The server converts Dolby Vision to SDR (HDR format not supported).",
      "The server converts E-AC3 5.1 to AAC 5.1 (HDR format not supported).",
    ]);
  });
});
