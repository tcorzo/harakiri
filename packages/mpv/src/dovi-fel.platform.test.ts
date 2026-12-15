// @vitest-environment node
import { execFileSync, spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { bundledMpv } from "./bundle";
import { MpvCommandError, spawnMpv } from "./client";
import type { MpvSpawnOptions } from "./client";

/**
 * What harakiri's mpv reports about the Dolby Vision profile 7 enhancement layer, pinned for the
 * bundled mpv and libplacebo (docs/research/09-dv7-fel-in-mpv.md). A later libplacebo that renames
 * the composing pass fails here. Each mpv renders one 4K frame on lavapipe under a nested KWin
 * virtual. The guest's own 3G scope (dev/vm/guest.sh) bounds every process in it, mpv included.
 */
const SAMPLE = "dovi-p7-hvce.mkv";

const fateDir =
  process.env.HARAKIRI_FATE_DIR ?? path.resolve(import.meta.dirname, "../../../.cache/fate");

const sample = path.join(fateDir, SAMPLE);

if (!existsSync(sample)) {
  throw new Error(`HARAKIRI_FATE_DIR has no ${SAMPLE}: run mise run media:fetch-fate`);
}

const LAYER = "enhancement layer";

const trackListSchema = z.array(z.looseObject({ type: z.string(), dependent: z.boolean() }));
const voPassesSchema = z.looseObject({ fresh: z.array(z.looseObject({ desc: z.string() })) });

/**
 * Lavapipe's Vulkan device UUID. libplacebo skips software devices unless one is named, and the
 * UUID encodes the Mesa version, so it is read from mpv (as apps/desktop/e2e/support/mpv.ts does).
 */
const lavapipeDeviceUuid = (): string => {
  const list = execFileSync(bundledMpv(), ["--no-config", "--vulkan-device=help"], {
    encoding: "utf-8",
  });

  const uuid = /'llvmpipe[^']*'.*UUID (?<uuid>[0-9a-f-]{36})/u.exec(list)?.groups?.uuid;

  if (uuid === undefined) {
    throw new Error(`mpv lists no lavapipe Vulkan device:\n${list}`);
  }

  return uuid;
};

/** Polls `read` until it stops throwing mpv's "property unavailable" and `ready` accepts it. */
const waitFor = async <T>(
  what: string,
  read: () => Promise<T>,
  ready: (value: T) => boolean,
  ms: number
): Promise<T> => {
  const deadline = Date.now() + ms;

  while (Date.now() < deadline) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop -- polling mpv until the frame is drawn
      const value = await read();

      if (ready(value)) {
        return value;
      }
    } catch (error) {
      if (!(error instanceof MpvCommandError)) {
        throw error;
      }
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- polling mpv until the frame is drawn
    await sleep(50);
  }

  throw new Error(`mpv did not report ${what} within ${ms} ms`);
};

interface Probe {
  readonly trackList: z.infer<typeof trackListSchema>;
  readonly colormatrix: string;
  readonly fresh: readonly string[];
  readonly screenshot: Buffer;
}

const GPU_NEXT = ["--vo=gpu-next", "--gpu-api=vulkan", "--gpu-context=waylandvk"];
const LEGACY = ["--vo=gpu", "--gpu-api=opengl", "--gpu-context=wayland"];

describe("Dolby Vision 7 FEL in harakiri's mpv", () => {
  const socket = `harakiri-dovi-${process.pid}`;
  let kwin: ChildProcess | undefined;
  let dir: string | undefined;
  let env: MpvSpawnOptions["env"];
  let vulkanDevice = "";
  const probes = new Map<string, Promise<Probe>>();

  beforeAll(async () => {
    const runtimeDir = process.env.XDG_RUNTIME_DIR;

    if (runtimeDir === undefined || runtimeDir === "") {
      throw new Error("XDG_RUNTIME_DIR is unset: run this through dev/vm/guest.sh exec");
    }

    dir = await mkdtemp(path.join(tmpdir(), "harakiri-dovi-"));
    vulkanDevice = lavapipeDeviceUuid();
    kwin = spawn(
      "kwin_wayland",
      ["--virtual", "--no-lockscreen", "--socket", socket, "--width", "1920", "--height", "1080"],
      { stdio: "ignore" }
    );
    const socketPath = path.join(runtimeDir, socket);
    const deadline = Date.now() + 10_000;

    while (!existsSync(socketPath)) {
      if (kwin.exitCode !== null || Date.now() > deadline) {
        throw new Error(`kwin_wayland did not create ${socketPath}`);
      }

      // oxlint-disable-next-line eslint/no-await-in-loop -- waiting for kwin's socket
      await sleep(100);
    }

    // mpv gets this process's environment with the nested KWin and no X display.
    const inherited = Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[0] !== "DISPLAY" && entry[1] !== undefined
    );

    env = { ...Object.fromEntries(inherited), WAYLAND_DISPLAY: socket };
  }, 20_000);

  afterAll(async () => {
    if (kwin !== undefined && kwin.exitCode === null) {
      kwin.kill("SIGTERM");
      await once(kwin, "exit");
    }

    if (dir !== undefined) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  /** One paused run on the sample: the first frame's properties and a `video` screenshot. */
  const probe = async (name: string, vo: readonly string[], extra: readonly string[] = []) => {
    const mpv = await spawnMpv({
      binary: bundledMpv(),
      config: "none",
      env,
      args: [
        ...vo,
        ...(vo === GPU_NEXT ? [`--vulkan-device=${vulkanDevice}`] : []),
        "--hwdec=no",
        "--ao=null",
        "--pause",
        "--keep-open=always",
        "--show-dependent-tracks=yes",
        ...extra,
        sample,
      ],
    });

    try {
      const colormatrix = await waitFor(
        "video-params",
        async () => await mpv.getProperty("video-params/colormatrix", z.string()),
        () => true,
        15_000
      );

      const passes = await waitFor(
        "vo-passes for the first frame",
        async () => await mpv.getProperty("vo-passes", voPassesSchema),
        (value) => value.fresh.length > 0,
        15_000
      );

      const trackList = await mpv.getProperty("track-list", trackListSchema);
      const png = path.join(dir ?? "", `${name}.png`);
      await mpv.command("screenshot-to-file", png, "video");

      return {
        trackList,
        colormatrix,
        fresh: passes.fresh.map((pass) => pass.desc),
        screenshot: await readFile(png),
      };
    } finally {
      await mpv.quit();
    }
  };

  /** Each run happens once, for the first test that reads it. */
  const run = async (name: string, vo: readonly string[], extra?: readonly string[]) => {
    let pending = probes.get(name);

    if (pending === undefined) {
      pending = probe(name, vo, extra);
      probes.set(name, pending);
    }

    return await pending;
  };

  const composed = async () => await run("on", GPU_NEXT);

  it("splits the layer into a dependent track", async () => {
    const { trackList } = await composed();
    const dependent = trackList.filter((track) => track.dependent);
    expect(dependent).toHaveLength(1);
    expect(dependent[0]).toMatchObject({
      type: "video",
      title: "Dolby Vision enhancement layer",
      "dolby-vision-profile": 7,
      "demux-w": 1920,
    });
  }, 30_000);

  it("reshapes with the RPU", async () => {
    const { colormatrix } = await composed();
    expect(colormatrix).toBe("dolbyvision");
  }, 30_000);

  it("composes the layer on gpu-next", async () => {
    const { fresh } = await composed();
    expect(fresh.some((desc) => desc.includes(LAYER))).toBe(true);
  }, 30_000);

  it("composes nothing with the layer turned off", async () => {
    const on = await composed();
    const off = await run("off", GPU_NEXT, ["--vf=format:enhancement-layer=no"]);
    expect(off.fresh.filter((desc) => desc.includes(LAYER))).toStrictEqual([]);
    expect(off.screenshot.equals(on.screenshot)).toBe(false);
  }, 60_000);

  it("composes nothing on the legacy renderer", async () => {
    const legacy = await run("legacy", LEGACY);
    expect(legacy.fresh.filter((desc) => desc.includes(LAYER))).toStrictEqual([]);
  }, 30_000);
});
