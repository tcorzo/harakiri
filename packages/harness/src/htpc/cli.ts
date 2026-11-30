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

/** Ctrl-C at a prompt stops the check without a result file. */
const stop = (): never => {
  cancel("Stopped: no result file written.");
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
  log.warn(
    "Quit harakiri now and start it again once the first item shows: only run logs started after the check began count."
  );

  const run = await runHtpcCheck({
    env: process.env,
    now: () => new Date(),
    logsDir: LOGS_DIR,
    home: homedir(),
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

  mkdirSync(REPORT_DIR, { recursive: true });
  const reportPath = path.join(REPORT_DIR, run.reportName);
  writeFileSync(reportPath, run.report);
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
