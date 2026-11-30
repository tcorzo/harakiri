import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setImmediate } from "node:timers/promises";

import {
  PLAYING_AS,
  RUN_STARTED,
  SOFTWARE_COMPOSITING,
  STARTING_MPV,
} from "@harakiri/desktop/run-log-lines";
import { getTextFormatter } from "@logtape/logtape";
import type { LogLevel, LogRecord } from "@logtape/logtape";
import { afterEach, describe, expect, it } from "vitest";

import { HTPC_REFUSAL, runHtpcCheck } from "./check";
import type { CheckIo } from "./check";
import { checklist, logSummary } from "./checklist";
import type { ChecklistItem } from "./checklist";
import { newestRunLog, parseRunLog } from "./run-log";
import type { RunLogFacts } from "./run-log";

/**
 * A run in Game Mode, two plays long, in the line shapes the AppImage writes. Paths are fakes,
 * the title is made up, and the header dump of the updater's error is cut.
 */
const EXCERPT = String.raw`2026-11-29 20:00:00.100 +00 [INF] harakiri·app: harakiri '0.2.0' on Electron '45.1.0', 'linux x64'; this run logs to '/opt/htpc/.config/harakiri/logs/harakiri-2026-11-29T20-00-00-4242.log'
2026-11-29 20:00:00.200 +00 [INF] harakiri·updates·electron-updater: 'Checking for update'
2026-11-29 20:00:00.300 +00 [ERR] harakiri·updates·electron-updater: 'Error: HttpError: 404 \n' +
  '"method: GET url: https://example.invalid/releases.atom"\n' +
  '    at createHttpError (/tmp/.mount_harakiAbCdEf/resources/app.asar/node_modules/builder-util-runtime/out/httpExecutor.js:53:12)'
2026-11-29 20:00:00.400 +00 [INF] harakiri·app: host {
  gamescopeDisplay: ':0',
  waylandDisplay: undefined,
  desktop: [ 'gamescope' ],
  secretBackend: undefined,
  encryptionAvailable: false
}; capabilities { secretStore: 'file', hdrSignalling: 'swapchain-formats' }
2026-11-29 20:00:01.000 +00 [ERR] harakiri·app: Electron's 'GPU' process is gone: 'crashed'
2026-11-29 20:00:01.500 +00 [ERR] harakiri·app: Electron's 'GPU' process is gone: 'crashed'
2026-11-29 20:00:02.000 +00 [ERR] harakiri·app: Electron's 'Utility' process is gone: 'killed'
2026-11-29 20:00:02.500 +00 [WRN] harakiri·app: Chromium composites in software (gpu_compositing 'disabled_software'): the UI may stutter
2026-11-29 20:01:00.000 +00 [INF] harakiri·player: Starting mpv '/usr/bin/mpv'
2026-11-29 20:01:00.100 +00 [DBG] harakiri·mpv: mpv: "[cplayer] Command line options: '--config-dir=/opt/htpc/.config/harakiri/mpv' '--idle=yes' '--vo=gpu-next' '--gpu-api=vulkan' '--target-colorspace-hint=auto' '--hwdec=auto-safe' '--fullscreen=yes' '--msg-level=all=v' '--force-media-title=A Film's Name' '--input-ipc-server=/tmp/harakiri-mpv-aaaaaa/ipc.sock'"
2026-11-29 20:01:00.101 +00 [DBG] harakiri·mpv: mpv: '[cplayer] mpv v0.41.0 Copyright © 2000-2025 mpv/MPlayer/mplayer2 projects'
2026-11-29 20:01:02.000 +00 [DBG] harakiri·mpv: mpv: 'Using hardware decoding (vulkan).'
2026-11-29 20:01:02.500 +00 [INF] harakiri·player·fidelity: Playing as 'SDR · E-AC3 5.1 decoded'
2026-11-29 20:01:02.501 +00 [WRN] harakiri·player·fidelity: Playing below best: 'The display takes SDR only, so HDR10 is tone-mapped to SDR.'
2026-11-29 20:05:00.000 +00 [INF] harakiri·player: Starting mpv '/tmp/.mount_harakiAbCdEf/resources/mpv/mpv'
2026-11-29 20:05:00.100 +00 [DBG] harakiri·mpv: mpv: "[cplayer] Command line options: '--config-dir=/opt/htpc/.config/harakiri/mpv' '--idle=yes' '--vo=gpu-next' '--gpu-api=vulkan' '--target-colorspace-hint=yes' '--hwdec=auto-safe' '--fullscreen=yes' '--audio-spdif=ac3,eac3,truehd' '--msg-level=all=v' '--force-media-title=Another Film' '--input-ipc-server=/tmp/harakiri-mpv-bbbbbb/ipc.sock'"
2026-11-29 20:05:00.101 +00 [DBG] harakiri·mpv: mpv: '[cplayer] mpv v0.42.0 Copyright © 2000-2026 mpv/MPlayer/mplayer2 projects'
2026-11-29 20:05:01.000 +00 [DBG] harakiri·mpv: mpv: '[vo/gpu-next/x11] Display 0 (gamescope): [0, 0, 1920, 1080] @ 59.962844 FPS'
2026-11-29 20:05:01.001 +00 [DBG] harakiri·mpv: mpv: '[vo/gpu-next] Video display: (0, 0) 3840x2160 -> (0, 0) 1920x1080'
2026-11-29 20:05:02.000 +00 [DBG] harakiri·mpv: mpv: 'Using hardware decoding (nvdec).'
2026-11-29 20:05:02.500 +00 [INF] harakiri·player·fidelity: Playing as 'Dolby Vision mapped to HDR10 · TrueHD Atmos 7.1 bitstream'
2026-11-29 20:05:02.501 +00 [WRN] harakiri·player·fidelity: Playing below best: 'Scaled down to 1920×1080 by the output.'
2026-11-29 20:05:07.500 +00 [INF] harakiri·player·fidelity: Playing as 'Dolby Vision with its enhancement layer mapped to HDR10 · TrueHD Atmos 7.1 bitstream'
2026-11-29 20:05:07.501 +00 [WRN] harakiri·player·fidelity: Playing below best: 'Scaled down to 1920×1080 by the output.'
`;

/** A record as the app's file sink formats it, so the parser is held to logtape's own output. */
const formatted = (
  category: readonly string[],
  level: LogLevel,
  template: string,
  properties: Readonly<Record<string, string>>
): string => {
  // Splitting on the captured name leaves text at even indices and a property name at odd ones.
  const message = template
    .split(/\{(?<name>\w+)\}/u)
    .map((part, index) => (index % 2 === 0 ? part : properties[part]));

  const record: LogRecord = {
    category,
    level,
    message,
    rawMessage: template,
    timestamp: Date.UTC(2026, 10, 29, 20),
    properties,
  };

  return getTextFormatter({ timestamp: "date-time-tz" })(record);
};

const dirs: string[] = [];

const logsDir = (names: readonly string[], text = (_dir: string) => EXCERPT): string => {
  const dir = mkdtempSync(path.join(tmpdir(), "htpc-logs-"));
  dirs.push(dir);

  for (const name of names) {
    writeFileSync(path.join(dir, name), text(dir));
  }

  return dir;
};

const removeDirs = (): void => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe(parseRunLog, () => {
  it("reads the bundled mpv and its version", () => {
    const facts = parseRunLog(EXCERPT);

    expect(facts.mpvBinary).toBe("/tmp/.mount_harakiAbCdEf/resources/mpv/mpv");
    expect(facts.mpvVersion).toBe("mpv v0.42.0");
  });

  it("reads harakiri's version from the run's first line", () => {
    expect(parseRunLog(EXCERPT).appVersion).toBe("0.2.0");
  });

  it("reads harakiri's own lines as logtape writes them", () => {
    const text = [
      formatted(["harakiri", "player"], "info", STARTING_MPV, {
        binary: "/opt/It's here/resources/mpv/mpv",
      }),
      formatted(["harakiri", "player", "fidelity"], "info", PLAYING_AS, {
        facts: "HDR10 · AC-3 5.1 bitstream",
      }),
      formatted(["harakiri", "app"], "warning", SOFTWARE_COMPOSITING, {
        status: "unavailable_software",
      }),
      formatted(["harakiri", "app"], "info", RUN_STARTED, {
        version: "0.3.1",
        electron: "45.1.0",
        platform: "linux x64",
        path: "/opt/htpc/.config/harakiri/logs/harakiri-2026-11-29T20-00-00-1.log",
      }),
    ].join("");

    expect(parseRunLog(text)).toMatchObject({
      appVersion: "0.3.1",
      mpvBinary: "/opt/It's here/resources/mpv/mpv",
      facts: ["HDR10", "AC-3 5.1 bitstream"],
      softwareCompositing: "unavailable_software",
    });
  });

  it("counts GPU process crashes", () => {
    expect(parseRunLog(EXCERPT).gpuProcessGone).toBe(2);
    expect(parseRunLog("").gpuProcessGone).toBe(0);
  });

  it("reads the updater's errors, first line only", () => {
    expect(parseRunLog(EXCERPT).updaterErrors).toStrictEqual(["Error: HttpError: 404 "]);
  });

  it("reads mpv's colorspace hint and spdif codecs from its command line", () => {
    const facts = parseRunLog(EXCERPT);

    expect(facts.colorspaceHint).toBe("yes");
    expect(facts.audioSpdif).toBe("ac3,eac3,truehd");
  });

  it("a play without passthrough has no spdif codecs", () => {
    const firstPlay = EXCERPT.slice(0, EXCERPT.indexOf("2026-11-29 20:05:00.000"));

    expect(parseRunLog(firstPlay)).toMatchObject({
      colorspaceHint: "auto",
      audioSpdif: undefined,
      mpvBinary: "/usr/bin/mpv",
      mpvVersion: "mpv v0.41.0",
    });
  });

  it("reads the hardware decoder", () => {
    expect(parseRunLog(EXCERPT).hwdec).toBe("nvdec");
  });

  it("reads the display size", () => {
    expect(parseRunLog(EXCERPT).display).toStrictEqual({
      name: "gamescope",
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      fps: 59.962844,
    });
  });

  it("reads the reported facts and downgrades", () => {
    const facts = parseRunLog(EXCERPT);

    expect(facts.facts).toStrictEqual([
      "Dolby Vision with its enhancement layer mapped to HDR10",
      "TrueHD Atmos 7.1 bitstream",
    ]);
    expect(facts.downgrades).toStrictEqual(["Scaled down to 1920×1080 by the output."]);
  });

  it("reads the app's warning that Chromium composites in software", () => {
    expect(parseRunLog(EXCERPT).softwareCompositing).toBe("disabled_software");
  });

  it("an empty log has no facts", () => {
    expect(parseRunLog("")).toStrictEqual({
      appVersion: undefined,
      mpvBinary: undefined,
      mpvVersion: undefined,
      gpuProcessGone: 0,
      softwareCompositing: undefined,
      updaterErrors: [],
      colorspaceHint: undefined,
      audioSpdif: undefined,
      hwdec: undefined,
      display: undefined,
      facts: [],
      downgrades: [],
    });
  });
});

describe(newestRunLog, () => {
  afterEach(removeDirs);

  it("the newest log is the one read, and a log older than the check's start window fails", () => {
    const dir = logsDir([
      "harakiri-2026-11-29T19-59-59-100.log",
      "harakiri-2026-11-29T20-00-00-200.log",
      "harakiri-2026-11-29T20-10-30-300.log",
      "notes.txt",
    ]);

    expect(newestRunLog(dir, new Date("2026-11-29T20:00:00.400Z"))).toStrictEqual({
      path: path.join(dir, "harakiri-2026-11-29T20-10-30-300.log"),
      startedAt: new Date("2026-11-29T20:10:30Z"),
    });
    expect(newestRunLog(dir, new Date("2026-11-29T20:10:31Z"))).toBeNull();
    expect(newestRunLog(path.join(dir, "missing"), new Date(0))).toBeNull();
  });

  it("a log started in the check's own second counts", () => {
    const dir = logsDir(["harakiri-2026-11-29T20-00-00-200.log"]);
    // The file's mtime is not what decides: the name's start time is.
    utimesSync(path.join(dir, "harakiri-2026-11-29T20-00-00-200.log"), 0, 0);

    expect(newestRunLog(dir, new Date("2026-11-29T20:00:00.900Z"))?.startedAt).toStrictEqual(
      new Date("2026-11-29T20:00:00Z")
    );
  });
});

const items: readonly ChecklistItem[] = [
  { id: "manual", phase: "5", text: "Do something by hand" },
  {
    id: "gpu",
    phase: "10",
    text: "The UI is GPU-rendered",
    auto: (facts) =>
      facts.gpuProcessGone === 0
        ? null
        : `Electron's GPU process died ${facts.gpuProcessGone} times`,
  },
  { id: "last", phase: "#20", text: "One more by hand" },
];

/** Echoes the paths the log names, so a test reads how the report spells them. */
const pathsItem: ChecklistItem = {
  id: "paths",
  phase: "8",
  text: "paths",
  auto: (facts: RunLogFacts) => `${facts.mpvBinary} ${facts.updaterErrors.join("")}`,
};

/** `/home`, built so lint-private's home-path rule does not read the invented owner as a real one. */
const HOME_ROOT = ["", "home"].join("/");

/** The logs sit at the home's top, so the report names them `~/<file>`. */
const io = (overrides: Partial<CheckIo>): CheckIo => {
  const dir = logsDir(["harakiri-2026-11-29T20-00-00-200.log"]);

  return {
    env: { HARAKIRI_HTPC: "1" },
    now: () => new Date("2026-11-29T20:00:00.400Z"),
    logsDir: dir,
    home: dir,
    save: () => {},
    done: async () => {
      await setImmediate();
    },
    passed: async () => {
      await setImmediate();

      return true;
    },
    ...overrides,
  };
};

/** What item `id` reads from a log with `text`. */
const auto = (id: string, text: string) =>
  checklist.find((item) => item.id === id)?.auto?.(parseRunLog(text));

describe("the checklist's log reads", () => {
  it("truehd fails on a downgrade the watcher logged, though mpv started bitstreaming TrueHD", () => {
    expect(auto("truehd", EXCERPT)).toBe(
      "Playing below best: Scaled down to 1920×1080 by the output."
    );
  });

  it("truehd agrees with a TrueHD bitstream and no downgrade", () => {
    const noDowngrade = EXCERPT.split("\n")
      .filter((line) => !line.includes("Playing below best"))
      .join("\n");

    expect(auto("truehd", noDowngrade)).toBeNull();
  });

  it("asks every item once, in the README's order, with one switch to Game Mode", () => {
    expect(checklist.map((item) => item.id)).toStrictEqual([
      "updater",
      "add-to-steam",
      "desktop-sign-in",
      "keyring",
      "gpu",
      "steam-running",
      "quick-access",
      "overlay",
      "bundled-mpv",
      "truehd",
      "hdr-on",
      "hdr-off",
      "scaled",
      "game-resolution",
      "refresh",
      "fel",
      "update",
    ]);
  });

  it("only the first two items are in Desktop Mode, and the sign-in item asks for the library", () => {
    expect(checklist.find((item) => item.id === "desktop-sign-in")?.text).toBe(
      "Switch to Game Mode (the SSH session stays) and start harakiri from Steam: the first launch opens on the library, with no second sign-in. This fails until the owner decides how a desktop sign-in carries into Game Mode (the PRD's open questions)"
    );
    expect(
      checklist.filter((item) => item.text.includes("Desktop Mode")).map((item) => item.id)
    ).toStrictEqual(["updater", "add-to-steam"]);
  });

  it("gpu fails on the software-compositing warning, though the GPU process never died", () => {
    const noCrash = EXCERPT.split("\n")
      .filter((line) => !line.includes("process is gone"))
      .join("\n");

    expect(auto("gpu", noCrash)).toBe(
      "Chromium composites in software (gpu_compositing disabled_software)"
    );
    expect(auto("gpu", noCrash.replace(/^.*composites in software.*$/mu, ""))).toBeNull();
    expect(auto("gpu", EXCERPT)).toBe("Electron's GPU process died 2 time(s)");
  });

  it("update reads harakiri's version, which the Shows line names", () => {
    expect(checklist.find((item) => item.id === "update")?.text).toBe(
      'Answered on a rerun after the next release: on a first pass there is no newer release, so answer no. On the rerun, start the AppImage the first pass checked, now the older one, from Steam in Game Mode, and let it download the update. Choose "Restart to update" in Settings: harakiri comes back, and Steam still shows it running. Quit, then start it from Steam again: the Shows line names the new version'
    );
    expect(auto("update", EXCERPT)).toBeNull();
    expect(auto("update", "")).toBe("the run log names no harakiri version");
    expect(logSummary(parseRunLog(EXCERPT))).toMatch(/^harakiri 0\.2\.0; mpv /u);
  });
});

describe(runHtpcCheck, () => {
  afterEach(removeDirs);

  it("refuses to run without HARAKIRI_HTPC", async () => {
    const asked: string[] = [];

    await expect(
      runHtpcCheck(
        io({
          env: {},
          done: async (item) => {
            asked.push(item.id);
            await setImmediate();
          },
        }),
        items
      )
    ).rejects.toThrow(HTPC_REFUSAL);
    await expect(runHtpcCheck(io({ env: { HARAKIRI_HTPC: "0" } }), items)).rejects.toThrow(
      "htpc:check runs only on the HTPC: set HARAKIRI_HTPC=1 in .env"
    );
    expect(asked).toStrictEqual([]);
  });

  it("a failed manual item fails the run but not the rest of the checklist", async () => {
    const asked: [string, string | null | undefined][] = [];

    const run = await runHtpcCheck(
      io({
        passed: async (item, evidence) => {
          asked.push([item.id, evidence.auto]);
          await setImmediate();

          return item.id !== "manual";
        },
      }),
      items
    );

    expect(asked).toStrictEqual([
      ["manual", undefined],
      ["gpu", "Electron's GPU process died 2 times"],
      ["last", undefined],
    ]);
    expect(run.results.map((r) => [r.item.id, r.passed])).toStrictEqual([
      ["manual", false],
      ["gpu", true],
      ["last", true],
    ]);
    expect(run.exitCode).toBe(1);
    expect(run.reportName).toBe("2026-11-29T20-00-00.md");
    expect(run.report).toContain(
      "- Run log: ~/harakiri-2026-11-29T20-00-00-200.log, started 2026-11-29T20:00:00.000Z"
    );
  });

  it("the owner's answer decides, and the log's reason is kept as evidence", async () => {
    const run = await runHtpcCheck(io({}), items);

    expect(run.exitCode).toBe(0);
    expect(run.report).toContain("- Log: Electron's GPU process died 2 times");
  });

  it("an item read from the log with no run log since the start names the start", async () => {
    const run = await runHtpcCheck(
      io({
        now: () => new Date("2026-11-29T21:00:00Z"),
        passed: async () => {
          await setImmediate();

          return false;
        },
      }),
      items.slice(1, 2)
    );

    expect(run.results[0]?.evidence.auto).toBe(
      "no run log started since the check began at 2026-11-29T21:00:00.000Z"
    );
    expect(run.exitCode).toBe(1);
  });

  it("saves the report after each answer, so a dropped session keeps what was answered", async () => {
    const saves: [string, string][] = [];

    await runHtpcCheck(
      io({
        save: (name, report) => {
          saves.push([name, report]);
        },
      }),
      items
    );

    expect(saves.map(([name]) => name)).toStrictEqual([
      "2026-11-29T20-00-00.md",
      "2026-11-29T20-00-00.md",
      "2026-11-29T20-00-00.md",
    ]);
    expect(saves[0]?.[1].split("\n").slice(0, 6)).toStrictEqual([
      "# HTPC check",
      "",
      "Started 2026-11-29T20:00:00.400Z. 1 of 1 passed. 2 of 3 not answered.",
      "",
      "## manual (Phase 5): pass",
      "",
    ]);
    expect(saves[2]?.[1]).toContain("Started 2026-11-29T20:00:00.400Z. 3 of 3 passed.\n");
  });

  it("the report names every path under the home from ~, the mpv binary too", async () => {
    const dir = logsDir(
      ["harakiri-2026-11-29T20-00-00-200.log"],
      (home) =>
        `2026-11-29 20:01:00.000 +00 [INF] harakiri·player: Starting mpv '${home}/mpv/build/mpv'\n`
    );

    const run = await runHtpcCheck(io({ logsDir: dir, home: `${dir}/` }), [
      { id: "mpv", phase: "8", text: "mpv", auto: (facts) => `started ${facts.mpvBinary}` },
    ]);

    expect(run.report).not.toContain(dir);
    expect(run.report).toContain("- Log: started ~/mpv/build/mpv\n");
    expect(run.report).toContain("- Run log: ~/harakiri-2026-11-29T20-00-00-200.log,");
    expect(run.report).toContain("- Shows: harakiri of no version; mpv ~/mpv/build/mpv; ");
  });

  it("the report names the home from ~ through its real path and the /home alias too", async () => {
    const dir = realpathSync(logsDir([]));
    const real = path.join(dir, "real");
    const link = path.join(dir, "link");
    mkdirSync(real);
    symlinkSync(real, link);

    const logs = logsDir(
      ["harakiri-2026-11-29T20-00-00-200.log"],
      () =>
        `2026-11-29 20:01:00.000 +00 [INF] harakiri·player: Starting mpv '${real}/mpv'\n` +
        `2026-11-29 20:01:00.100 +00 [ERR] harakiri·updates: 'cannot read ${HOME_ROOT}/owner/Applications/harakiri.AppImage'\n`
    );

    const viaLink = await runHtpcCheck(io({ logsDir: logs, home: link }), [pathsItem]);

    const viaVar = await runHtpcCheck(io({ logsDir: logs, home: `/var${HOME_ROOT}/owner` }), [
      pathsItem,
    ]);

    expect(viaLink.report).toContain(
      `- Log: ~/mpv cannot read ${HOME_ROOT}/owner/Applications/harakiri.AppImage\n`
    );
    expect(viaVar.report).toContain(
      `- Log: ${real}/mpv cannot read ~/Applications/harakiri.AppImage\n`
    );
  });
});
