import { readFileSync, realpathSync } from "node:fs";

import { checklist, logSummary } from "./checklist";
import type { ChecklistItem } from "./checklist";
import { newestRunLog, parseRunLog } from "./run-log";

export const HTPC_REFUSAL = "htpc:check runs only on the HTPC: set HARAKIRI_HTPC=1 in .env";

/** What the newest run log since the check began says about one item. */
export interface Evidence {
  readonly log: { readonly path: string; readonly startedAt: Date } | null;
  /** The item's `auto` result: a reason, null when the log agrees, undefined for a manual item. */
  readonly auto: string | null | undefined;
  /** What the log shows, in one line, or undefined without a log. */
  readonly summary: string | undefined;
}

export interface ItemResult {
  readonly item: ChecklistItem;
  readonly passed: boolean;
  readonly evidence: Evidence;
}

/** Everything the check touches outside itself, so tests can stand in for the owner and the clock. */
export interface CheckIo {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly now: () => Date;
  /** Where the AppImage writes its run logs. */
  readonly logsDir: string;
  /** The home directory, which the report names `~`. */
  readonly home: string;
  /**
   * Keeps the report so far, under `.cache/htpc/<reportName>`. Called after each answer, so a
   * dropped session keeps what was answered.
   */
  readonly save: (reportName: string, report: string) => void;
  /** Shows the item and waits until the owner has done it. */
  readonly done: (item: ChecklistItem) => Promise<void>;
  /** Shows the log's evidence and asks the owner whether the item passed. */
  readonly passed: (item: ChecklistItem, evidence: Evidence) => Promise<boolean>;
}

export interface CheckRun {
  readonly results: readonly ItemResult[];
  /** The result file's name, under `.cache/htpc/`. */
  readonly reportName: string;
  readonly report: string;
  readonly exitCode: number;
}

const realHome = (home: string): string => {
  try {
    return realpathSync(home);
  } catch {
    return home;
  }
};

/**
 * Every spelling of `home`: as given, its real path, and the `/home` ↔ `/var/home` alias (on
 * Bazzite the home is under `/var/home`, and `/home` links there).
 */
const homeSpellings = (home: string): string[] => {
  const roots = [home, realHome(home)].map((root) => root.replace(/\/+$/u, ""));

  const aliases = roots.flatMap((root) => {
    if (root.startsWith("/var/home/")) {
      return [root.slice("/var".length)];
    }

    return root.startsWith("/home/") ? [`/var${root}`] : [];
  });

  // Longest first, so a `/var/home` spelling is replaced whole, never left as `/var~/`.
  return [...new Set([...roots, ...aliases])]
    .filter((root) => root !== "")
    .toSorted((a, b) => b.length - a.length);
};

/** Names each path under `home`, in any spelling, from `~`: the report goes to a public issue. */
const fromHome = (home: string, text: string): string => {
  let named = text;

  for (const root of homeSpellings(home)) {
    named = named.replaceAll(`${root}/`, "~/");
  }

  return named;
};

const evidenceOf = (item: ChecklistItem, logsDir: string, startedAt: Date): Evidence => {
  const log = newestRunLog(logsDir, startedAt);

  if (log === null) {
    return {
      log,
      auto:
        item.auto === undefined
          ? undefined
          : `no run log started since the check began at ${startedAt.toISOString()}`,
      summary: undefined,
    };
  }

  const facts = parseRunLog(readFileSync(log.path, "utf-8"));

  return { log, auto: item.auto?.(facts), summary: logSummary(facts) };
};

const logLine = (auto: string | null | undefined): string => {
  if (auto === undefined) {
    return "not read from the log";
  }

  return auto ?? "agrees";
};

const renderReport = (
  startedAt: Date,
  results: readonly ItemResult[],
  total: number,
  home: string
): string => {
  const failed = results.filter((result) => !result.passed).length;
  const unanswered = total - results.length;

  const sections = results.map(({ item, passed, evidence }) =>
    [
      `## ${item.id} (Phase ${item.phase}): ${passed ? "pass" : "FAIL"}`,
      "",
      item.text,
      "",
      `- Answer: ${passed ? "yes" : "no"}`,
      `- Log: ${logLine(evidence.auto)}`,
      `- Run log: ${evidence.log === null ? "none since the check began" : `${evidence.log.path}, started ${evidence.log.startedAt.toISOString()}`}`,
      ...(evidence.summary === undefined ? [] : [`- Shows: ${evidence.summary}`]),
    ].join("\n")
  );

  const status = `Started ${startedAt.toISOString()}. ${results.length - failed} of ${results.length} passed.`;

  return fromHome(
    home,
    [
      "# HTPC check",
      "",
      unanswered === 0 ? status : `${status} ${unanswered} of ${total} not answered.`,
      "",
      ...sections.flatMap((section) => [section, ""]),
    ].join("\n")
  );
};

/**
 * Walks the owner through `items` on the HTPC: each item is done, then judged by the owner with
 * the newest run log since the check began as evidence. A failed item fails the run, and the
 * rest are still asked. The report is saved after each answer; a rerun starts over.
 */
export const runHtpcCheck = async (
  io: CheckIo,
  items: readonly ChecklistItem[] = checklist
): Promise<CheckRun> => {
  if (io.env.HARAKIRI_HTPC !== "1") {
    throw new Error(HTPC_REFUSAL);
  }

  const startedAt = io.now();
  const reportName = `${startedAt.toISOString().slice(0, 19).replaceAll(":", "-")}.md`;
  const results: ItemResult[] = [];

  for (const item of items) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the owner does one item at a time
    await io.done(item);
    const evidence = evidenceOf(item, io.logsDir, startedAt);
    // oxlint-disable-next-line eslint/no-await-in-loop -- the owner answers one item at a time
    const passed = await io.passed(item, evidence);
    results.push({ item, passed, evidence });
    io.save(reportName, renderReport(startedAt, results, items.length, io.home));
  }

  return {
    results,
    reportName,
    report: renderReport(startedAt, results, items.length, io.home),
    exitCode: results.every((result) => result.passed) ? 0 : 1,
  };
};
