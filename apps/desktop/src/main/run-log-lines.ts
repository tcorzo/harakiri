/**
 * The run log lines that `mise run htpc:check` (packages/harness/src/htpc) reads as evidence. The
 * code that writes each line uses its template from here, so the check reads what the app writes.
 * This module imports nothing: the harness loads it outside Electron.
 */

/** Each run's log is named for its start time in UTC, so a name sorts with its age. */
export const RUN_LOG_NAME = /^harakiri-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d+)?\.log$/u;

/** The logger category of the updater; electron-updater's own lines log under a child of it. */
export const UPDATES_CATEGORY = ["harakiri", "updates"] as const;

/** Written before each mpv spawn, with the binary's path. */
export const STARTING_MPV = "Starting mpv {binary}";

/** Written when one of Electron's child processes (`GPU`, `Utility`, …) dies. */
export const PROCESS_GONE = "Electron's {type} process is gone: {reason}";

/** The run's first line, with the app's version. */
export const RUN_STARTED =
  "harakiri {version} on Electron {electron}, {platform}; this run logs to {path}";

/** Written once, after the first page loads, when Chromium does not composite on the GPU. */
export const SOFTWARE_COMPOSITING =
  "Chromium composites in software (gpu_compositing {status}): the UI may stutter";

/** Written for each downgrade when the player's view changes. */
export const PLAYING_BELOW_BEST = "Playing below best: {message}";

/** Written when the player's view changes: its facts' texts, joined by {@link FACT_SEPARATOR}. */
export const PLAYING_AS = "Playing as {facts}";

export const FACT_SEPARATOR = " · ";
