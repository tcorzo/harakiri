#!/usr/bin/env bun
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { cancel, confirm, intro, isCancel, log, outro, text } from "@clack/prompts";

import { runHtpcCheck } from "./check";
import type { Evidence } from "./check";

/** Where Electron keeps the AppImage's logs on Linux: `<config>/<productName>/logs`. */
const LOGS_DIR = path.join(
  process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config"),
  "harakiri",
  "logs"
);

const REPORT_DIR = path.resolve(import.meta.dirname, "../../../../.cache/htpc");

/** The result file the check last wrote, once the first item is answered. */
let saved: string | undefined;

/** Ctrl-C at a prompt stops the check; the result file keeps the answers so far. */
const stop = (): never => {
  cancel(
    saved === undefined
      ? "Stopped before the first answer: no result file written."
      : `Stopped. The answers so far are in ${saved}. A rerun starts over.`
  );
  process.exit(130);
};

const evidenceLine = (evidence: Evidence): string => {
  if (evidence.log === null) {
    return "No run log since the check began.";
  }

  return `Run log ${evidence.log.path}: ${evidence.summary ?? ""}`;
};

const main = async (): Promise<number> => {
  intro("harakiri HTPC check");
  log.info(
    "Run this over SSH from a phone or a laptop: switching to Game Mode ends the desktop session, and any terminal in it. The result file is rewritten after each answer; a rerun starts over."
  );
  log.warn(
    "Quit harakiri now, and start it only when an item says so: only run logs started after the check began count."
  );

  const run = await runHtpcCheck({
    env: process.env,
    now: () => new Date(),
    logsDir: LOGS_DIR,
    home: homedir(),
    save: (reportName, report) => {
      mkdirSync(REPORT_DIR, { recursive: true });
      saved = path.join(REPORT_DIR, reportName);
      writeFileSync(saved, report);
    },
    done: async (item) => {
      log.step(`${item.id} (Phase ${item.phase}): ${item.text}`);
      const ready = await text({ message: "Do it now, then press Enter", defaultValue: "" });

      if (isCancel(ready)) {
        stop();
      }
    },
    passed: async (item, evidence) => {
      log.info(evidenceLine(evidence));

      if (evidence.auto !== undefined) {
        (evidence.auto === null ? log.success : log.warn)(`The log: ${evidence.auto ?? "agrees"}`);
      }

      const answer = await confirm({ message: `Did ${item.id} pass?` });

      return isCancel(answer) ? stop() : answer;
    },
  });

  const reportPath = path.join(REPORT_DIR, run.reportName);
  const failed = run.results.filter((result) => !result.passed).map((result) => result.item.id);
  outro(
    failed.length === 0
      ? `All ${run.results.length} checks passed. Result: ${reportPath}`
      : `Failed: ${failed.join(", ")}. Result: ${reportPath}`
  );

  return run.exitCode;
};

try {
  process.exitCode = await main();
} catch (error) {
  log.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
