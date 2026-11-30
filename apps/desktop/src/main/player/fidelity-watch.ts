import { fidelityView, observe, playedPicture } from "@harakiri/fidelity";
import type {
  Action,
  FidelityState,
  FidelityView,
  Observation,
  Renderer,
  SoundSource,
} from "@harakiri/fidelity";
import { getLogger } from "@logtape/logtape";
import { match } from "ts-pattern";
import { z } from "zod";

import { FACT_SEPARATOR, PLAYING_AS, PLAYING_BELOW_BEST } from "../run-log-lines";

const logger = getLogger(["harakiri", "player", "fidelity"]);

/** The part of the mpv client the watcher needs, so tests can stand in for mpv. */
export interface FidelityMpv {
  getProperty: <T>(name: string, schema: z.ZodType<T>) => Promise<T>;
  setProperty: (name: string, value: string | number) => Promise<void>;
}

export interface WatchOptions {
  /** The mpv audio track that should be playing, or false for none. */
  readonly aid: () => number | false | undefined;
  readonly paused: () => boolean;
  /** Whether the stream has a picture to render. */
  readonly video: boolean;
  /** Where playback started, to return to if the outputs fail before ever playing. */
  readonly startSeconds: number;
  readonly onChange: (view: FidelityView) => void;
  readonly intervalMs?: number;
}

export interface FidelityWatch {
  view: () => FidelityView;
  /** Call before switching the audio track: sets what mpv may bitstream for the new one. */
  selectSound: (sound: SoundSource | null) => Promise<void>;
  /** Call on each warning mpv logs about its audio output (`ao/…`). */
  audioOutputWarning: () => void;
  /** Call on each error mpv logs about its video output (`vo/…`). */
  rendererError: () => void;
  /** Call on each warning or error mpv logs about the Dolby Vision enhancement layer. */
  enhancementLayerWarning: () => void;
  /** Starts sampling; call once the file has loaded. Warnings before it still count. */
  start: () => void;
  /** One look at mpv; the interval calls it, and tests call it directly. */
  sample: () => Promise<void>;
  stop: () => void;
}

/** Samples kept to judge the audio output; a PipeWire stream that fails reopens and fails again. */
const AUDIO_WINDOW = 4;
const AUDIO_FAILURES = 3;

/** Samples a newly selected renderer gets to open its window before it is judged. */
const RENDERER_SETTLE = 4;

const RENDERER_OPTIONS: Readonly<Record<Renderer, { readonly vo: string; readonly api: string }>> =
  {
    vulkan: { vo: "gpu-next", api: "vulkan" },
    opengl: { vo: "gpu-next", api: "opengl" },
    "opengl-legacy": { vo: "gpu", api: "opengl" },
  };

const TargetParams = z.object({ gamma: z.string() });

const OsdDimensions = z.object({ w: z.number(), h: z.number() });
const VideoParams = z.object({ dw: z.number(), dh: z.number() });

const TrackList = z.array(
  z.object({
    id: z.number(),
    type: z.string(),
    albumart: z.boolean().optional(),
    // A Dolby Vision enhancement layer, listed with `--show-dependent-tracks=yes`.
    dependent: z.boolean().optional(),
  })
);

/** The render passes of the last frame; `fresh` is empty while no new frame was drawn. */
const VoPasses = z.object({ fresh: z.array(z.object({ desc: z.string() })) });

/** libplacebo names the pass that composes the enhancement layer after it. */
const LAYER_PASS = "enhancement layer";

/** Frames drawn without the composing pass before the layer is judged not to be composed. */
const LAYER_WINDOW = 10;

/** What mpv logs when the enhancement layer does not reach the picture. */
const LAYER_LINES = [
  "'dovi_split' BSF not available in libavcodec; rendering base layer only.",
  "Failed to set up enhancement-layer decoder; rendering base layer only.",
  "Failed to set up enhancement-layer pairing.",
  "Failed setting up enhancement layer; rendering base layer only.",
  "Failed sampling enhancement layer; falling back to base-layer-only rendering",
];

export interface MpvLog {
  readonly prefix: string;
  readonly level: string;
  readonly text: string;
}

/** Which watcher call a line mpv logs belongs to, or null for none. */
export const routeMpvLog = (
  log: MpvLog
): "audioOutput" | "renderer" | "enhancementLayer" | null => {
  // libplacebo's enhancement-layer error is a `vo` error, but the renderer itself still works.
  if (LAYER_LINES.some((line) => log.text.includes(line))) {
    return "enhancementLayer";
  }

  if (log.prefix.startsWith("ao")) {
    return "audioOutput";
  }

  if (log.prefix.startsWith("vo") && log.level !== "warn") {
    return "renderer";
  }

  return null;
};

const HDR_GAMMAS = new Set(["pq", "hlg"]);

/** Reads a property that mpv reports as unavailable while its subsystem is down. */
const optional = async <T>(
  mpv: FidelityMpv,
  name: string,
  schema: z.ZodType<T>
): Promise<T | undefined> => {
  try {
    return await mpv.getProperty(name, schema);
  } catch {
    return undefined;
  }
};

/**
 * Watches mpv's audio and video outputs, feeds what it sees to the fidelity engine, and applies
 * the engine's step-downs: a bitstream that stops playing is decoded, and a renderer that cannot
 * start gives way to the next one.
 */
export const watchFidelity = (
  mpv: FidelityMpv,
  initial: FidelityState,
  options: WatchOptions
): FidelityWatch => {
  let state = initial;
  let shown = JSON.stringify(fidelityView(state));
  let audioSamples: boolean[] = [];
  let audioWarnings = 0;
  let rendererErrors = 0;
  let settling = 0;
  let display: boolean | undefined;
  let sentSize: string | undefined;
  // With both outputs down mpv has no clock and races through the file, so a step-down returns
  // to the last moment something was playing.
  let lastHealthy: number | undefined;

  const expectsLayer = playedPicture(initial)?.enhancementLayer === true;

  let layerWarnings = 0;
  let layerFrames = 0;
  // Set once the layer is known applied or dropped. A window without the pass only says there is
  // nothing to compose yet: a film's first frames (logos, a black intro) can have nothing for
  // the layer to add, so the passes are still read after it.
  let layerJudged = false;
  let layerNone = false;

  const apply = async (action: Action, reselect: boolean): Promise<void> => {
    await match(action)
      .with({ kind: "setBitstream" }, async ({ codecs }) => {
        await mpv.setProperty("audio-spdif", codecs.join(","));
        const aid = options.aid();

        // mpv picks passthrough when it opens the decoder, so a playing track is reopened.
        if (reselect && aid !== false && aid !== undefined) {
          await mpv.setProperty("aid", "no");
          await mpv.setProperty("aid", aid);
        }
      })
      .with({ kind: "setRenderer" }, async ({ renderer }) => {
        const { vo, api } = RENDERER_OPTIONS[renderer];
        await mpv.setProperty("gpu-api", api);
        await mpv.setProperty("vo", vo);
        // mpv drops the video track when its output fails, and `vid=auto` does not bring it back
        // mid-file: the track is selected again by id, which opens the new renderer. The
        // enhancement layer is a video track of its own, which mpv pairs with the base layer.
        const tracks = await optional(mpv, "track-list", TrackList);

        const video = tracks?.find(
          (track) => track.type === "video" && track.albumart !== true && track.dependent !== true
        );

        await mpv.setProperty("vid", video?.id ?? "auto");
      })
      .exhaustive();
  };

  const learn = async (observation: Observation, failure: boolean): Promise<void> => {
    const step = observe(state, observation);
    ({ state } = step);

    for (const action of step.actions) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- the engine's actions reach mpv in the order it gave them
        await apply(action, failure);
      } catch (error) {
        logger.warn("Applying {action} failed: {error}", { action, error });
      }
    }

    if (failure) {
      try {
        await mpv.setProperty("time-pos", lastHealthy ?? options.startSeconds);
      } catch (error) {
        logger.warn("Returning after a step-down failed: {error}", { error });
      }
    }

    const view = fidelityView(state);
    const next = JSON.stringify(view);

    if (next === shown) {
      return;
    }

    shown = next;
    logger.info(PLAYING_AS, { facts: view.facts.map((fact) => fact.text).join(FACT_SEPARATOR) });

    for (const downgrade of view.downgrades) {
      logger.warn(PLAYING_BELOW_BEST, { message: downgrade.message, downgrade });
    }

    options.onChange(view);
  };

  const sample = async (): Promise<void> => {
    const [ao, vo, position] = await Promise.all([
      optional(mpv, "current-ao", z.string()),
      optional(mpv, "current-vo", z.string()),
      optional(mpv, "time-pos", z.number()),
    ]);

    const aid = options.aid();
    const audioSelected = aid !== false && aid !== undefined;

    // A PipeWire stream in error reopens about once a second, so with video keeping the clock
    // `current-ao` is present half the time; mpv's own warnings between samples settle it.
    const warned = audioWarnings > 0;
    audioWarnings = 0;

    if (audioSelected && !options.paused()) {
      audioSamples = [...audioSamples, ao !== undefined && !warned].slice(-AUDIO_WINDOW);
      const failures = audioSamples.filter((open) => !open).length;

      if (audioSamples.length === AUDIO_WINDOW && failures >= AUDIO_FAILURES) {
        audioSamples = [];
        await learn({ kind: "audioOutputFailed" }, true);
      }
    }

    // A PipeWire stream that keeps failing is open for a moment between attempts, so only a
    // whole window of open samples, or a working renderer, marks a moment worth returning to.
    const audioHealthy = audioSamples.length === AUDIO_WINDOW && audioSamples.every(Boolean);

    if (position !== undefined && ((options.video && vo !== undefined) || audioHealthy)) {
      lastHealthy = position;
    }

    const view = fidelityView(state);

    if (!options.video || view.renderer === "none") {
      return;
    }

    if (settling > 0) {
      settling -= 1;

      return;
    }

    // No video output alone proves nothing (`--vid=no` has none); mpv's error says it failed.
    const failed = vo === undefined && rendererErrors > 0;
    rendererErrors = 0;

    if (failed) {
      settling = RENDERER_SETTLE;
      display = undefined;
      sentSize = undefined;
      layerWarnings = 0;
      layerFrames = 0;
      layerJudged = false;
      layerNone = false;
      await learn({ kind: "rendererFailed" }, true);

      return;
    }

    if (vo === undefined) {
      return;
    }

    const target = await optional(mpv, "video-target-params", TargetParams);

    if (target === undefined) {
      return;
    }

    const hdr = HDR_GAMMAS.has(target.gamma);

    if (hdr !== display) {
      display = hdr;
      await learn({ kind: "displayTarget", hdr }, false);
    }

    await sampleEnhancementLayer(vo);
    await sampleOutputSize();
  };

  /**
   * One composing pass shows the layer reaches the picture. A window of frames without one means
   * mpv either found no layer to compose (it lists one in `track-list`) or lost it on the way.
   */
  const sampleEnhancementLayer = async (vo: string): Promise<void> => {
    if (!expectsLayer) {
      return;
    }

    if (layerWarnings > 0) {
      layerWarnings = 0;
      layerJudged = true;
      await learn({ kind: "enhancementLayer", layer: "dropped" }, false);

      return;
    }

    // Only gpu-next composes the layer, and the engine already counts it lost on the others.
    if (layerJudged || vo !== "gpu-next") {
      return;
    }

    const passes = await optional(mpv, "vo-passes", VoPasses);

    if (passes === undefined || passes.fresh.length === 0) {
      return;
    }

    if (passes.fresh.some((pass) => pass.desc.includes(LAYER_PASS))) {
      layerJudged = true;
      await learn({ kind: "enhancementLayer", layer: "applied" }, false);

      return;
    }

    layerFrames += 1;

    if (layerNone || layerFrames < LAYER_WINDOW) {
      return;
    }

    const tracks = await optional(mpv, "track-list", TrackList);

    if (tracks === undefined) {
      return;
    }

    const listed = tracks.some((track) => track.type === "video" && track.dependent === true);
    layerJudged = !listed;
    layerNone = listed;
    await learn({ kind: "enhancementLayer", layer: listed ? "none" : "dropped" }, false);
  };

  /** The output is 0×0 until its window is up; only a real size is judged against the picture. */
  const sampleOutputSize = async (): Promise<void> => {
    const [osd, params] = await Promise.all([
      optional(mpv, "osd-dimensions", OsdDimensions),
      optional(mpv, "video-params", VideoParams),
    ]);

    if (osd === undefined || params === undefined) {
      return;
    }

    if (osd.w <= 0 || osd.h <= 0 || params.dw <= 0 || params.dh <= 0) {
      return;
    }

    const key = `${osd.w}x${osd.h}/${params.dw}x${params.dh}`;

    if (key === sentSize) {
      return;
    }

    sentSize = key;
    await learn(
      {
        kind: "outputSize",
        output: { width: osd.w, height: osd.h },
        picture: { width: params.dw, height: params.dh },
      },
      false
    );
  };

  const sampleOrWarn = async (): Promise<void> => {
    try {
      await sample();
    } catch (error) {
      logger.warn("Fidelity sample failed: {error}", { error });
    }
  };

  let timer: NodeJS.Timeout | undefined;

  return {
    view: () => fidelityView(state),
    selectSound: async (sound) => {
      await learn({ kind: "soundTrack", sound }, false);
    },
    audioOutputWarning: () => {
      audioWarnings += 1;
    },
    rendererError: () => {
      rendererErrors += 1;
    },
    enhancementLayerWarning: () => {
      layerWarnings += 1;
    },
    start: () => {
      timer ??= setInterval(() => {
        void sampleOrWarn();
      }, options.intervalMs ?? 500);
    },
    sample,
    stop: () => {
      clearInterval(timer);
    },
  };
};
