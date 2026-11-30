import { setImmediate } from "node:timers/promises";

import { startFidelity } from "@harakiri/fidelity";
import type { AudioOutput, Delivery, PictureSource } from "@harakiri/fidelity";
import { configure, reset as resetLogging } from "@logtape/logtape";
import type { LogRecord } from "@logtape/logtape";
import { afterEach, describe, expect, it } from "vitest";
import type { z } from "zod";

import { routeMpvLog, watchFidelity } from "./fidelity-watch";
import type { FidelityMpv, FidelityWatch } from "./fidelity-watch";

/** A property value as mpv reports it to the watcher. */
type MpvValue =
  | string
  | number
  | { readonly gamma: string }
  | { readonly w: number; readonly h: number }
  | { readonly dw: number; readonly dh: number }
  | { readonly fresh: readonly { readonly desc: string }[]; readonly redraw: readonly [] }
  | readonly {
      readonly id: number;
      readonly type: string;
      readonly albumart?: boolean;
      readonly dependent?: boolean;
    }[];

type SetValue = Parameters<FidelityMpv["setProperty"]>[1];

/**
 * Stands in for mpv. Properties absent from `props` read as unavailable, as mpv reports a dead
 * output. `react` changes them when the watcher sets something, as mpv did in the probes.
 */
const fakeMpv = (props: Map<string, MpvValue>, react: (name: string, value: SetValue) => void) => {
  const sets: [string, SetValue][] = [];
  const reads: string[] = [];

  const mpv: FidelityMpv = {
    getProperty: async <T>(name: string, schema: z.ZodType<T>) => {
      reads.push(name);

      if (!props.has(name)) {
        throw new Error("property unavailable");
      }

      const value = schema.parse(props.get(name));
      // mpv answers over its IPC socket, so the stand-in answers on a later turn as well.
      await setImmediate();

      return value;
    },
    setProperty: async (name, value) => {
      sets.push([name, value]);
      react(name, value);
      await setImmediate();
    },
  };

  return { mpv, sets, reads };
};

const receiver: AudioOutput = { kind: "known", name: "AV receiver", bitstream: ["eac3", "truehd"] };

const hdr10: PictureSource = { range: "HDR10", label: "HDR10", enhancementLayer: false };

/** A Dolby Vision profile 7 file with a full enhancement layer. */
const fel: PictureSource = { range: "Dolby Vision", label: "Dolby Vision", enhancementLayer: true };

const start = (picture: PictureSource, delivery: Delivery) =>
  startFidelity({
    picture,
    sound: { carriage: "eac3", label: "E-AC3" },
    delivery,
    output: receiver,
    hdrSignalling: "colour-management",
  });

const watches: FidelityWatch[] = [];

const watcherOn = (
  mpv: FidelityMpv,
  options: { paused?: boolean; picture?: PictureSource; delivery?: Delivery } = {}
) => {
  const changes: string[][] = [];

  const watcher = watchFidelity(
    mpv,
    start(options.picture ?? hdr10, options.delivery ?? { kind: "direct" }),
    {
      aid: () => 1,
      paused: () => options.paused ?? false,
      video: true,
      startSeconds: 0,
      intervalMs: 60_000,
      onChange: (view) => {
        changes.push(view.facts.map((fact) => fact.text));
      },
    }
  );

  watches.push(watcher);

  return { watcher, changes };
};

/** Samples once per step, after `before` sets up what mpv shows for that step. */
const sampleEach = async <T>(
  watcher: FidelityWatch,
  steps: readonly T[],
  before: (step: T) => void
) => {
  for (const step of steps) {
    before(step);
    // oxlint-disable-next-line eslint/no-await-in-loop -- each sample reads the state the previous one left
    await watcher.sample();
  }
};

const pictureFact = (watcher: FidelityWatch) => watcher.view().facts[0]?.text;

const samples = async (watcher: FidelityWatch, count: number) => {
  await sampleEach(watcher, Array.from({ length: count }), () => {});
};

describe("fidelity watcher", () => {
  afterEach(() => {
    for (const watch of watches.splice(0)) {
      watch.stop();
    }
  });

  it("a bitstream whose output keeps dying is switched to decoding, and the track reopened", async () => {
    const props = new Map<string, MpvValue>([
      ["current-vo", "gpu-next"],
      ["video-target-params", { gamma: "pq" }],
    ]);

    const { mpv, sets } = fakeMpv(props, (name, value) => {
      if (name === "aid" && value === 1 && props.get("audio-spdif") === "") {
        props.set("current-ao", "pipewire");
      }

      if (name === "audio-spdif") {
        props.set("audio-spdif", value);
      }
    });

    const { watcher, changes } = watcherOn(mpv);

    await samples(watcher, 3);
    expect(sets).toStrictEqual([]);
    await samples(watcher, 1);
    expect(sets).toStrictEqual([
      ["audio-spdif", ""],
      ["aid", "no"],
      ["aid", 1],
      ["time-pos", 0],
    ]);
    expect(changes.at(-1)).toStrictEqual(["HDR10", "E-AC3 decoded to PCM"]);
    expect(watcher.view().downgrades.map((d) => d.message)).toStrictEqual([
      "AV receiver stopped taking the E-AC3 bitstream, so harakiri decodes it.",
    ]);

    await samples(watcher, 8);
    expect(sets).toHaveLength(4);
  });

  it("one dropped sample out of four is a reopen, not a failure", async () => {
    const props = new Map<string, MpvValue>([["current-vo", "gpu-next"]]);
    const { mpv, sets } = fakeMpv(props, () => {});
    const { watcher } = watcherOn(mpv);

    await sampleEach(watcher, [true, false, true, true, false, true, true, true], (open) => {
      if (open) {
        props.set("current-ao", "pipewire");
      } else {
        props.delete("current-ao");
      }
    });

    expect(sets).toStrictEqual([]);
  });

  it("an output that reopens between samples is caught by mpv's warnings", async () => {
    const props = new Map<string, MpvValue>([
      ["current-ao", "pipewire"],
      ["current-vo", "gpu-next"],
    ]);

    const { mpv, sets } = fakeMpv(props, () => {});
    const { watcher } = watcherOn(mpv);

    await sampleEach(watcher, Array.from({ length: 4 }), () => {
      watcher.audioOutputWarning();
    });

    expect(sets[0]).toStrictEqual(["audio-spdif", ""]);
  });

  it("a paused player is not judged on its audio output", async () => {
    const { mpv, sets } = fakeMpv(
      new Map<string, MpvValue>([["current-vo", "gpu-next"]]),
      () => {}
    );

    const { watcher } = watcherOn(mpv, { paused: true });
    await samples(watcher, 6);
    expect(sets).toStrictEqual([]);
  });

  it("a renderer that cannot start gives way to OpenGL, which then shows the picture", async () => {
    const props = new Map<string, MpvValue>([
      ["current-ao", "pipewire"],
      [
        "track-list",
        [
          { id: 1, type: "audio" },
          { id: 1, type: "video" },
          { id: 2, type: "video", albumart: true },
        ],
      ],
    ]);

    const { mpv, sets } = fakeMpv(props, (name, value) => {
      if (name === "vid" && value === 1) {
        props.set("current-vo", "gpu-next");
        props.set("video-target-params", { gamma: "bt.1886" });
      }
    });

    const { watcher, changes } = watcherOn(mpv);

    watcher.rendererError();
    await samples(watcher, 1);
    expect(sets).toStrictEqual([
      ["gpu-api", "opengl"],
      ["vo", "gpu-next"],
      ["vid", 1],
      ["time-pos", 0],
    ]);
    await samples(watcher, 1);
    expect(changes.at(-1)).toStrictEqual(["HDR10 tone-mapped to SDR", "E-AC3 bitstream"]);
    expect(watcher.view().downgrades.map((d) => d.reason)).toStrictEqual([
      { kind: "rendererFailed", renderer: "opengl" },
    ]);
  });

  it("an HDR display leaves the picture as it is, and an SDR one is reported", async () => {
    const props = new Map<string, MpvValue>([
      ["current-ao", "pipewire"],
      ["current-vo", "gpu-next"],
      ["video-target-params", { gamma: "pq" }],
    ]);

    const { mpv } = fakeMpv(props, () => {});
    const { watcher } = watcherOn(mpv);
    await samples(watcher, 2);
    expect(watcher.view().downgrades).toStrictEqual([]);

    props.set("video-target-params", { gamma: "bt.1886" });
    await samples(watcher, 1);
    expect(watcher.view().downgrades.map((d) => d.reason)).toStrictEqual([{ kind: "displaySdr" }]);
  });

  it("an output smaller than the picture is reported, and 0×0 before the output is up is not", async () => {
    const props = new Map<string, MpvValue>([
      ["current-ao", "pipewire"],
      ["current-vo", "gpu-next"],
      ["video-target-params", { gamma: "pq" }],
      ["osd-dimensions", { w: 0, h: 0 }],
      ["video-params", { dw: 3840, dh: 2160 }],
    ]);

    const { mpv } = fakeMpv(props, () => {});
    const { watcher } = watcherOn(mpv);
    await samples(watcher, 2);
    expect(watcher.view().downgrades).toStrictEqual([]);

    props.set("osd-dimensions", { w: 1920, h: 1080 });
    await samples(watcher, 1);
    expect(watcher.view().downgrades.map((d) => d.reason)).toStrictEqual([
      { kind: "scaledDown", output: { width: 1920, height: 1080 } },
    ]);

    props.set("osd-dimensions", { w: 3840, h: 2160 });
    await samples(watcher, 1);
    expect(watcher.view().downgrades).toStrictEqual([]);
  });

  it("a step-down returns to the last moment an output was playing", async () => {
    const props = new Map<string, MpvValue>([
      ["current-vo", "gpu-next"],
      ["time-pos", 41.5],
    ]);

    const { mpv, sets } = fakeMpv(props, () => {});
    const { watcher } = watcherOn(mpv);
    await samples(watcher, 1);
    props.set("time-pos", 300);
    props.delete("current-vo");
    watcher.rendererError();
    await samples(watcher, 1);
    expect(sets.find(([name]) => name === "time-pos")).toStrictEqual(["time-pos", 41.5]);
  });

  it("no video output without mpv's error is a choice, not a failed renderer", async () => {
    const { mpv, sets } = fakeMpv(
      new Map<string, MpvValue>([["current-ao", "pipewire"]]),
      () => {}
    );

    const { watcher } = watcherOn(mpv);
    await samples(watcher, 6);
    expect(sets).toStrictEqual([]);
  });

  it("choosing a track after the output broke keeps mpv decoding", async () => {
    const props = new Map<string, MpvValue>([["current-vo", "gpu-next"]]);
    const { mpv, sets } = fakeMpv(props, () => {});
    const { watcher } = watcherOn(mpv);
    await samples(watcher, 4);
    sets.length = 0;
    await watcher.selectSound({ carriage: "truehd", label: "TrueHD Atmos" });
    expect(sets).toStrictEqual([]);
    expect(watcher.view().facts[1]).toStrictEqual({
      text: "TrueHD Atmos decoded to PCM",
      state: "decoded",
    });
  });

  describe("the Dolby Vision 7 enhancement layer", () => {
    const composed = {
      fresh: [{ desc: "color decoding, reshaping, enhancement layer" }],
      redraw: [],
    } as const;

    const baseOnly = { fresh: [{ desc: "color decoding, reshaping" }], redraw: [] } as const;

    const withLayer = [
      { id: 1, type: "video" },
      { id: 2, type: "video", dependent: true },
      { id: 1, type: "audio" },
    ] as const;

    const playing = (passes: MpvValue, tracks: MpvValue = withLayer) =>
      new Map<string, MpvValue>([
        ["current-ao", "pipewire"],
        ["current-vo", "gpu-next"],
        ["video-target-params", { gamma: "pq" }],
        ["vo-passes", passes],
        ["track-list", tracks],
      ]);

    it("a pass seen once marks the layer applied, whatever later samples show", async () => {
      const props = playing(composed);
      const { mpv } = fakeMpv(props, () => {});
      const { watcher } = watcherOn(mpv, { picture: fel });

      await samples(watcher, 1);
      expect(pictureFact(watcher)).toBe("Dolby Vision with its enhancement layer mapped to HDR10");

      props.set("vo-passes", baseOnly);
      props.set("track-list", [{ id: 1, type: "video" }]);
      await samples(watcher, 12);
      expect(pictureFact(watcher)).toBe("Dolby Vision with its enhancement layer mapped to HDR10");
      expect(watcher.view().downgrades).toStrictEqual([]);
    });

    it("no pass in a whole window means no layer to apply", async () => {
      const { mpv } = fakeMpv(playing(baseOnly), () => {});
      const { watcher } = watcherOn(mpv, { picture: fel });

      await samples(watcher, 10);
      expect(pictureFact(watcher)).toBe("Dolby Vision mapped to HDR10");
      expect(watcher.view().downgrades).toStrictEqual([]);
    });

    it("a pass after a window without one still marks the layer applied", async () => {
      const props = playing(baseOnly);
      const { mpv } = fakeMpv(props, () => {});
      const { watcher } = watcherOn(mpv, { picture: fel });

      await samples(watcher, 10);
      expect(pictureFact(watcher)).toBe("Dolby Vision mapped to HDR10");

      props.set("vo-passes", composed);
      await samples(watcher, 1);
      expect(pictureFact(watcher)).toBe("Dolby Vision with its enhancement layer mapped to HDR10");
      expect(watcher.view().downgrades).toStrictEqual([]);
    });

    it("a transcode that encodes the picture never reads vo-passes", async () => {
      const { mpv, reads } = fakeMpv(playing(composed), () => {});

      const { watcher } = watcherOn(mpv, {
        picture: fel,
        delivery: {
          kind: "transcode",
          reasons: ["VideoCodecNotSupported"],
          picture: { range: "SDR", label: "SDR", enhancementLayer: false },
          sound: { carriage: "eac3", label: "E-AC3" },
        },
      });

      await samples(watcher, 12);
      expect(reads).not.toContain("vo-passes");
    });

    it("a transcode that copies the picture still reads the layer", async () => {
      const { mpv, reads } = fakeMpv(playing(composed), () => {});

      const { watcher } = watcherOn(mpv, {
        picture: fel,
        delivery: {
          kind: "transcode",
          reasons: ["AudioCodecNotSupported"],
          picture: fel,
          sound: { carriage: "eac3", label: "E-AC3" },
        },
      });

      await samples(watcher, 1);
      expect(reads).toContain("vo-passes");
      expect(pictureFact(watcher)).toBe("Dolby Vision with its enhancement layer mapped to HDR10");
    });

    it("logs the facts each time the view changes, for the run log", async () => {
      const records: LogRecord[] = [];
      await configure({
        reset: true,
        sinks: {
          memory: (record) => {
            records.push(record);
          },
        },
        loggers: [
          { category: ["harakiri"], lowestLevel: "debug", sinks: ["memory"] },
          { category: ["logtape", "meta"], sinks: [] },
        ],
      });

      try {
        const { mpv } = fakeMpv(playing(composed), () => {});
        const { watcher } = watcherOn(mpv, { picture: fel });

        await samples(watcher, 1);
        expect(
          records.flatMap((r) => (r.level === "info" ? [r.message.join("")] : []))
        ).toStrictEqual([
          "Playing as Dolby Vision with its enhancement layer mapped to HDR10 · E-AC3 bitstream",
        ]);
      } finally {
        await resetLogging();
      }
    });

    it("no pass and no dependent track means the layer was dropped", async () => {
      const { mpv } = fakeMpv(playing(baseOnly, [{ id: 1, type: "video" }]), () => {});
      const { watcher } = watcherOn(mpv, { picture: fel });

      await samples(watcher, 9);
      expect(watcher.view().downgrades).toStrictEqual([]);
      await samples(watcher, 1);
      expect(pictureFact(watcher)).toBe("Dolby Vision base layer mapped to HDR10");
      expect(watcher.view().downgrades.map((d) => d.reason)).toStrictEqual([
        { kind: "enhancementLayerDropped" },
      ]);
    });

    it("samples with no frame do not count", async () => {
      const props = playing({ fresh: [], redraw: [] }, [{ id: 1, type: "video" }]);
      const { mpv } = fakeMpv(props, () => {});
      const { watcher } = watcherOn(mpv, { picture: fel });

      await samples(watcher, 20);
      props.set("vo-passes", baseOnly);
      await samples(watcher, 9);
      expect(watcher.view().downgrades).toStrictEqual([]);
      await samples(watcher, 1);
      expect(watcher.view().downgrades.map((d) => d.reason)).toStrictEqual([
        { kind: "enhancementLayerDropped" },
      ]);
    });

    it("an enhancement-layer warning drops the layer", async () => {
      const { mpv } = fakeMpv(playing(baseOnly), () => {});
      const { watcher } = watcherOn(mpv, { picture: fel });

      watcher.enhancementLayerWarning();
      await samples(watcher, 1);
      expect(pictureFact(watcher)).toBe("Dolby Vision base layer mapped to HDR10");
      expect(watcher.view().downgrades.map((d) => d.reason)).toStrictEqual([
        { kind: "enhancementLayerDropped" },
      ]);
    });

    it("a renderer step-down reselects the base layer, never the dependent layer", async () => {
      const props = new Map<string, MpvValue>([
        ["current-ao", "pipewire"],
        [
          "track-list",
          [
            { id: 2, type: "video", dependent: true },
            { id: 1, type: "video" },
            { id: 1, type: "audio" },
          ],
        ],
      ]);

      const { mpv, sets } = fakeMpv(props, () => {});
      const { watcher } = watcherOn(mpv, { picture: fel });

      watcher.rendererError();
      await samples(watcher, 1);
      expect(sets).toStrictEqual([
        ["gpu-api", "opengl"],
        ["vo", "gpu-next"],
        ["vid", 1],
        ["time-pos", 0],
      ]);
    });

    it("a file without a layer never reads vo-passes", async () => {
      const { mpv, reads } = fakeMpv(playing(composed), () => {});
      const { watcher } = watcherOn(mpv);

      await samples(watcher, 12);
      expect(reads).not.toContain("vo-passes");
      expect(pictureFact(watcher)).toBe("HDR10");
    });
  });
});

describe(routeMpvLog, () => {
  it("libplacebo's enhancement-layer error drops the layer, not the renderer", () => {
    expect(
      routeMpvLog({
        prefix: "vo/gpu-next/libplacebo",
        level: "error",
        text: "Failed sampling enhancement layer; falling back to base-layer-only rendering\n",
      })
    ).toBe("enhancementLayer");
  });

  // The `vf` prefixes are not taken from mpv: routing reads only the text.
  it.each([
    {
      prefix: "mkv",
      text: "Dolby Vision EL: 'dovi_split' BSF not available in libavcodec; rendering base layer only.\n",
    },
    {
      prefix: "lavf",
      text: "Dolby Vision EL: 'dovi_split' BSF not available in libavcodec; rendering base layer only.\n",
    },
    {
      prefix: "vf",
      text: "Failed to set up enhancement-layer decoder; rendering base layer only.\n",
    },
    { prefix: "vf", text: "Failed to set up enhancement-layer pairing.\n" },
    {
      prefix: "vo/gpu-next",
      text: "Failed setting up enhancement layer; rendering base layer only.\n",
    },
  ])("mpv's warning under $prefix drops the layer: $text", ({ prefix, text }) => {
    expect(routeMpvLog({ prefix, level: "warn", text })).toBe("enhancementLayer");
  });

  it("an unrelated vo error is the renderer's", () => {
    expect(
      routeMpvLog({
        prefix: "vo/gpu-next",
        level: "error",
        text: "Failed initializing any suitable GPU context!\n",
      })
    ).toBe("renderer");
  });

  it("an ao warning is the audio output's", () => {
    expect(
      routeMpvLog({ prefix: "ao/pipewire", level: "warn", text: "Stream in error state\n" })
    ).toBe("audioOutput");
  });

  it("an unrelated vo warning goes nowhere", () => {
    expect(
      routeMpvLog({ prefix: "vo/gpu-next", level: "warn", text: "Unsupported format\n" })
    ).toBeNull();
  });
});
