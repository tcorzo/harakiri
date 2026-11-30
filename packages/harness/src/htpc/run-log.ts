import { readdirSync } from "node:fs";
import path from "node:path";

import {
  FACT_SEPARATOR,
  PLAYING_AS,
  PLAYING_BELOW_BEST,
  PROCESS_GONE,
  RUN_LOG_NAME,
  RUN_STARTED,
  SOFTWARE_COMPOSITING,
  STARTING_MPV,
  UPDATES_CATEGORY,
} from "@harakiri/desktop/run-log-lines";
import { MPV_LOG_LINE } from "@harakiri/mpv";

/** mpv's `Display 0 (<name>): [x, y, w, h] @ <fps> FPS`: the output gamescope or X11 gives it. */
export interface DisplayLine {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
}

/**
 * What one run log shows. The play fields (mpv's binary, version, command line, decoder, display,
 * facts and downgrades) are the last play's: each `Starting mpv` line starts them afresh.
 */
export interface RunLogFacts {
  /** harakiri's version, from the run's first line. */
  readonly appVersion: string | undefined;
  readonly mpvBinary: string | undefined;
  /** As mpv prints it, e.g. `mpv v0.42.0`. */
  readonly mpvVersion: string | undefined;
  /** How often Electron's GPU process died in the run. */
  readonly gpuProcessGone: number;
  /** The `gpu_compositing` status when the app warned that Chromium composites in software. */
  readonly softwareCompositing: string | undefined;
  /** The first line of each error the updater logged in the run. */
  readonly updaterErrors: readonly string[];
  /** `--target-colorspace-hint` on mpv's command line. */
  readonly colorspaceHint: string | undefined;
  /** `--audio-spdif` on mpv's command line, or undefined when it bitstreams nothing. */
  readonly audioSpdif: string | undefined;
  /** The decoder in mpv's `Using hardware decoding (<name>)`. */
  readonly hwdec: string | undefined;
  readonly display: DisplayLine | undefined;
  /** The player's facts as it last reported them, picture first. */
  readonly facts: readonly string[];
  /** The downgrades the player reported with those facts. */
  readonly downgrades: readonly string[];
}

interface LogRecord {
  readonly level: string;
  readonly category: string;
  readonly message: string;
}

/** The start of each record logtape's text formatter writes; a value's later lines follow it. */
const RECORD_HEAD =
  /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} \S+ \[(?<level>[A-Z]{3})\] (?<category>[^:\s]+): /u;

const records = (text: string): LogRecord[] => {
  const found: { level: string; category: string; lines: string[] }[] = [];

  for (const line of text.split("\n")) {
    const head = RECORD_HEAD.exec(line);

    if (head?.groups !== undefined) {
      const { level = "", category = "" } = head.groups;
      found.push({ level, category, lines: [line.slice(head[0].length)] });
    } else if (line !== "") {
      found.at(-1)?.lines.push(line);
    }
  }

  return found.map(({ level, category, lines }) => ({
    level,
    category,
    message: lines.join("\n"),
  }));
};

const escapeRegExp = (text: string): string => text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, "\\$&");

/**
 * Matches a message written from `template`: each `{name}` is captured, and the captures are
 * returned in order, unquoted. Null when the message is not one of the template's.
 */
const templateMatcher = (template: string): ((message: string) => string[] | null) => {
  const parts = template.split(/\{\w+\}/u).map(escapeRegExp);
  const pattern = new RegExp(`^${parts.join("([\\s\\S]*?)")}$`, "u");

  return (message) => {
    const found = pattern.exec(message);

    return found === null ? null : found.slice(1).map(unquote);
  };
};

const ESCAPES = new Map([
  ["n", "\n"],
  ["t", "\t"],
  ["r", "\r"],
]);

const QUOTES = new Set(["'", '"', "`"]);

/** Undoes how `util.inspect` quotes a string; any other value is returned as written. */
const unquote = (value: string): string => {
  const [quote = ""] = value;

  if (value.length < 2 || !QUOTES.has(quote) || !value.endsWith(quote)) {
    return value;
  }

  return value
    .slice(1, -1)
    .replaceAll(/\\(?<char>.)/gu, (_, char: string) => ESCAPES.get(char) ?? char);
};

/** A string value inspect split over lines (`'a\n' +`): the first line's text only. */
const firstLine = (message: string): string => {
  const [head = ""] = message.split("\n");

  return unquote(head.replace(/ \+$/u, "")).replace(/\n$/u, "");
};

const startingMpv = templateMatcher(STARTING_MPV);
const processGone = templateMatcher(PROCESS_GONE);
const runStarted = templateMatcher(RUN_STARTED);
const softwareCompositing = templateMatcher(SOFTWARE_COMPOSITING);
const playingAs = templateMatcher(PLAYING_AS);
const playingBelowBest = templateMatcher(PLAYING_BELOW_BEST);
const mpvLine = templateMatcher(MPV_LOG_LINE);

const MPV_VERSION = /^\[cplayer\] (?<version>mpv v\S+)/u;
const COMMAND_LINE = "[cplayer] Command line options: ";
const HWDEC = /Using hardware decoding \((?<name>[^)]+)\)/u;

const DISPLAY =
  /^\[vo\/[^\]]+\] Display 0 \((?<name>.*)\): \[(?<x>-?\d+), (?<y>-?\d+), (?<width>\d+), (?<height>\d+)\] @ (?<fps>[\d.]+) FPS/u;

/** One option of mpv's logged command line, which quotes each argument in `'`. */
const option = (commandLine: string, name: string): string | undefined =>
  new RegExp(`'--${escapeRegExp(name)}=(?<value>[^']*)'`, "u").exec(commandLine)?.groups?.value;

const UPDATES = UPDATES_CATEGORY.join("·");

interface Play {
  mpvBinary?: string;
  mpvVersion?: string;
  colorspaceHint?: string;
  audioSpdif?: string;
  hwdec?: string;
  display?: DisplayLine;
  facts: string[];
  downgrades: string[];
}

const readMpvLine = (play: Play, line: string): void => {
  const version = MPV_VERSION.exec(line)?.groups?.version;

  if (version !== undefined) {
    play.mpvVersion = version;
  }

  if (line.startsWith(COMMAND_LINE)) {
    play.colorspaceHint = option(line, "target-colorspace-hint");
    play.audioSpdif = option(line, "audio-spdif");
  }

  const hwdec = HWDEC.exec(line)?.groups?.name;

  if (hwdec !== undefined) {
    play.hwdec = hwdec;
  }

  const display = DISPLAY.exec(line)?.groups;

  if (display !== undefined) {
    play.display = {
      name: display.name ?? "",
      x: Number(display.x),
      y: Number(display.y),
      width: Number(display.width),
      height: Number(display.height),
      fps: Number(display.fps),
    };
  }
};

/** Reads a run log's text, as `apps/desktop/src/main/run-log.ts` writes it, into its facts. */
export const parseRunLog = (text: string): RunLogFacts => {
  let play: Play = { facts: [], downgrades: [] };
  let gpuProcessGone = 0;
  const updaterErrors: string[] = [];
  let appVersion: string | undefined;
  let software: string | undefined;

  for (const record of records(text)) {
    if (
      record.level === "ERR" &&
      (record.category === UPDATES || record.category.startsWith(`${UPDATES}·`))
    ) {
      updaterErrors.push(firstLine(record.message));
    }

    const binary = startingMpv(record.message)?.[0];

    if (binary !== undefined) {
      play = { mpvBinary: binary, facts: [], downgrades: [] };
    }

    if (processGone(record.message)?.[0] === "GPU") {
      gpuProcessGone += 1;
    }

    appVersion ??= runStarted(record.message)?.[0];
    software ??= softwareCompositing(record.message)?.[0];

    const facts = playingAs(record.message)?.[0];

    if (facts !== undefined) {
      // The downgrades the player logs next belong with these facts.
      play.facts = facts === "" ? [] : facts.split(FACT_SEPARATOR);
      play.downgrades = [];
    }

    const downgrade = playingBelowBest(record.message)?.[0];

    if (downgrade !== undefined) {
      play.downgrades.push(downgrade);
    }

    const line = mpvLine(record.message)?.[0];

    if (line !== undefined) {
      readMpvLine(play, line);
    }
  }

  return {
    appVersion,
    mpvBinary: play.mpvBinary,
    mpvVersion: play.mpvVersion,
    gpuProcessGone,
    softwareCompositing: software,
    updaterErrors,
    colorspaceHint: play.colorspaceHint,
    audioSpdif: play.audioSpdif,
    hwdec: play.hwdec,
    display: play.display,
    facts: play.facts,
    downgrades: play.downgrades,
  };
};

/** A run log's start, from its name: `harakiri-2026-11-29T20-00-00-<pid>.log` is in UTC. */
const startOf = (name: string): Date => {
  const stamp = name.slice("harakiri-".length, "harakiri-".length + 19);
  const [date = "", time = ""] = stamp.split("T");

  return new Date(`${date}T${time.replaceAll("-", ":")}Z`);
};

/**
 * The newest run log in `dir` that started at or after `since`, or null. A name keeps its start
 * to the second, so a log started in the same second as `since` counts.
 */
export const newestRunLog = (
  dir: string,
  since: Date
): { path: string; startedAt: Date } | null => {
  let names: string[];

  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }

  const floor = Math.floor(since.getTime() / 1000) * 1000;

  const newest = names
    .filter((name) => RUN_LOG_NAME.test(name) && startOf(name).getTime() >= floor)
    .toSorted()
    .at(-1);

  return newest === undefined ? null : { path: path.join(dir, newest), startedAt: startOf(newest) };
};
