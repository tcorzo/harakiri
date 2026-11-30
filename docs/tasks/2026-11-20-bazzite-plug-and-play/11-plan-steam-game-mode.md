# Steam Game Mode as the Main Target Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The docs name Steam Game Mode on Bazzite as harakiri's main target, a new user can follow the README from download to a film on the couch, and one opt-in command walks the owner through every HTPC check this epic deferred, reading the app's own run log where it can.

**Architecture:** A pure parser reads the newest run log that the AppImage writes (`~/.config/harakiri/logs/harakiri-*.log`, Electron's `logs` path) and turns known lines into pass/fail checks. A thin CLI (`scripts/htpc-check.ts`, `mise run htpc:check`) runs it, asks the owner about what only a person can see (the TV's HDR banner, the receiver's display, Steam's UI), and writes a dated Markdown result to attach to #20. The docs change in the same phase.

**Tech Stack:** Bun, TypeScript 7, zod, @clack/prompts (already the harness CLI's prompt library), vitest.

**Spec:** `docs/tasks/2026-11-20-bazzite-plug-and-play/03-structure-outline-bazzite-plug-and-play.md` (Phase 11), issue #20 (its checklist), and the "Manual Verification" items that Phases 1 to 10 deferred to the HTPC (listed in Task 1). The PRD decides scope.

## Global Constraints

- `docs/PRD.md` is the source of truth; README and CLAUDE.md follow it.
- No feature code names a platform (`scripts/lint-host.ts` covers `apps/desktop/src`). The HTPC check is a developer script under `scripts/`, outside that rule, but it still asks host facts from the log, not from its own guesses.
- No workstation paths, owner domains or library titles in tracked files (`scripts/lint-private.ts`). The check's result file goes under the gitignored `.cache/htpc/`.
- The HTPC check is opt-in, like `JELLYFIN_DEV_LIBRARY=own`: it runs only with `HARAKIRI_HTPC=1` (in `.env` or the environment) and otherwise throws `htpc:check runs only on the HTPC: set HARAKIRI_HTPC=1 in .env`. It is not part of `check`, CI or any hook.
- Tests assert literal values and never skip.
- Docs claim only what was observed. Steam's per-game resolution and the 120 Hz refresh recipe from #20 are not verified yet: the README states them as steps to try, and the check records whether they worked.
- Prose follows the repo's voice: short plain sentences, one idea each.

## Review Focus

1. **No run log, or an old one.** The owner runs the check before playing anything, or after a run of the dev build. Expect: the check names the log it read and its start time, and fails "no run log since <time>" rather than passing on an old log. → Task 1 test `the newest log is the one read, and a log older than the check's start window fails`.
2. **A log line moves or changes wording.** The parser keys on exact strings that other code writes. Expect: each expected line comes from a constant that the writer's own test pins, or the parser test uses a log excerpt copied from a real run (scrubbed). → Task 1 tests with a scrubbed excerpt.
3. **The check runs on the dev box.** Expect: without `HARAKIRI_HTPC=1` it throws naming the variable. → Task 1 test `refuses to run without HARAKIRI_HTPC`.
4. **A person answers "no".** Expect: a "no" is recorded as a failure with the item's text, the check carries on, and the exit code is non-zero when any item failed. → Task 1 test `a failed manual item fails the run but not the rest of the checklist`.
5. **A new user follows only the README in Game Mode.** Expect: the "Steam Game Mode" section needs nothing from elsewhere: download, run once on the desktop, add to Steam from harakiri, switch to Game Mode, Steam's HDR toggle, sign in. → Task 2, reviewed against Task 1's checklist.

---

### Task 1: `mise run htpc:check`

**Files:**

- Create: `packages/harness/src/htpc/run-log.ts` (pure: parse a run log's text into findings), `packages/harness/src/htpc/run-log.test.ts`, `packages/harness/src/htpc/checklist.ts` (the items), `packages/harness/src/htpc/cli.ts` (prompts, file IO, result file)
- Modify: `mise.toml` (`[tasks."htpc:check"]`), and, only if a needed line is not logged today, the one place in `apps/desktop/src/main` that should log it (see Step 1), with its test.

**Interfaces:**

- `parseRunLog(text: string): RunLogFacts` where `RunLogFacts` holds, each `undefined` when the log has no such line: `mpvBinary` (from `Starting mpv <path>`), `mpvVersion` (mpv's `mpv v0.42.0 …` line), `gpuProcessGone: number` (count of `Electron's GPU process is gone`), `colorspaceHint` and `audioSpdif` (from mpv's logged command line), `hwdec` (mpv's `Using hardware decoding (<name>)`), `display` (mpv's `Display 0 (<name>): [x, y, w, h] @ <fps> FPS`), `facts: string[]` and `downgrades: string[]` (the player's reported facts and "Playing below best" messages), `hostLine` (the `host … capabilities …` line).
- `newestRunLog(dir: string, since: Date): { path: string; startedAt: Date } | null`.
- `checklist: readonly ChecklistItem[]`, each `{ id, phase, text, auto?: (facts: RunLogFacts) => string | null }` (`auto` returns a failure reason or null).

The checklist is the deferred HTPC items from Phases 1 to 10, plus #20's open items:

| id              | Phase  | Item                                                                                                                                     | Read from the log                                                                |
| --------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| updater         | 1      | The AppImage from the release starts, and the updater logs no ERR                                                                        | no `[ERR]` line from `updates`                                                   |
| truehd          | 2, 8   | A TrueHD film shows Dolby TrueHD on the receiver                                                                                         | `audioSpdif` contains `truehd`                                                   |
| keyring         | 5      | In Game Mode: sign in, quit, launch again: harakiri opens on the library; Settings shows the no-keyring line                             | —                                                                                |
| hdr-on          | 6      | With Steam's HDR on, an HDR10 film reaches the TV as HDR (TV banner) and the player shows no downgrade                                   | `colorspaceHint` is `yes`; no downgrade                                          |
| hdr-off         | 6      | With Steam's HDR off, the player reports "The display takes SDR only"                                                                    | —                                                                                |
| scaled          | 6, #20 | The output size: `Display 0 (…)` in the log; a 1080p output on a 4K TV shows "Scaled down to 1920×1080 by the output"                    | `display`                                                                        |
| game-resolution | #20    | Steam → harakiri → Properties → Game Resolution: Native gives a 4K output (not yet verified)                                             | `display` width 3840                                                             |
| refresh         | #20    | `CUSTOM_REFRESH_RATES=60,120` and Refresh Rate 120 in Quick Access give a 120 Hz signal on the TV's own info (not yet verified)          | —                                                                                |
| bundled-mpv     | 8      | No distrobox wrapper on `PATH`; the run uses the bundled mpv 0.42                                                                        | `mpvBinary` ends with `resources/mpv/mpv`; `mpvVersion` starts with `mpv v0.42.` |
| fel             | 9      | A DV 7 FEL title: "Dolby Vision with its enhancement layer mapped to HDR10", no "enhancement layer dropped", NVDEC                       | `facts`, `downgrades`, `hwdec` is `nvdec` or `nvdec-copy`                        |
| add-to-steam    | 10     | Desktop Mode and Game Mode: "Add to Steam" adds harakiri with its artwork, without a Steam restart; Steam keeps the script as the target | —                                                                                |
| gpu             | 10     | From the shortcut, the UI is GPU-rendered                                                                                                | `gpuProcessGone` is 0                                                            |
| steam-running   | 10     | Steam shows harakiri as running; "Stop" closes harakiri and mpv                                                                          | —                                                                                |
| quick-access    | 10     | The Quick Access menu opens over harakiri and mpv                                                                                        | —                                                                                |
| overlay         | 8      | The Steam overlay does not draw over mpv (expected: mpv starts without `LD_PRELOAD`); say whether that matters                           | —                                                                                |

- [ ] **Step 1: Find each line in the code that writes it.** For each "Read from the log" cell, find the logger call or the mpv option (`--msg-level=all=v` in `playback.ts` puts mpv's own lines in the run log). If the player's facts are not logged today (the watcher logs only downgrades, `fidelity-watch.ts` "Playing below best"), add one `logger.info("Playing as {facts}", …)` where the watcher sends a changed view, with a test. Export each line's fixed text as a constant from where it is written when it is harakiri's own, and use that constant in the parser.
- [ ] **Step 2: Write the failing parser tests** in `run-log.test.ts` on a scrubbed excerpt in the file (no paths outside `/opt/…`-style fakes, no titles): `reads the bundled mpv and its version`, `counts GPU process crashes`, `reads mpv's colorspace hint and spdif codecs from its command line`, `reads the hardware decoder`, `reads the display size`, `reads the reported facts and downgrades`, `the newest log is the one read, and a log older than the check's start window fails`, each with literal expectations. Plus `refuses to run without HARAKIRI_HTPC` and `a failed manual item fails the run but not the rest of the checklist` against the CLI's pure core (inject the prompt and the clock).
- [ ] **Step 3: Run** `scripts/bounded.sh test 3G -- bun x vitest run packages/harness/src/htpc --maxWorkers=2`. Expected: fail.
- [ ] **Step 4: Implement.** The CLI: refuse without `HARAKIRI_HTPC=1`; note the start time; for each item print its text, ask the owner to do it, then read the newest log since the start and show the `auto` result next to a yes/no prompt (the owner's answer decides; the log result is evidence). Write `.cache/htpc/<ISO date>.md` with each item, the answer, the log evidence, the log's path relative to `~` (never the absolute home path), and exit non-zero if any item failed. `mise.toml`: `[tasks."htpc:check"]` with a description saying it is opt-in and runs on the HTPC.
- [ ] **Step 5: Run** the Step 3 command and `mise run check`; then run `mise run htpc:check` without the variable and confirm the message. Expected: pass; the message names `HARAKIRI_HTPC=1`.
- [ ] **Step 6: Commit** `feat(harness): walk the owner through the HTPC checks, reading the app's run log`.

### Task 2: The docs name Steam Game Mode as the main target

**Files:**

- Modify: `README.md` (a "Steam Game Mode" section under Getting started; the platform badge; "Build from source" says `mise run setup` is the developer setup and needs the harness tools, and a player installs the AppImage)
- Modify: `docs/PRD.md` (main target: Steam Game Mode on Bazzite; KDE Plasma on Wayland stays supported and is the dev platform; acceptance: launched from Steam with a GPU-rendered UI, sign in once, HDR10 at the TV with Steam's HDR on, bitstream at the receiver, a reason for every downgrade; harness tiers: the platform tier in the guest, the HTPC check as the opt-in last step)
- Modify: `CLAUDE.md` (intro and "How work is verified" name the main target and `mise run htpc:check`)

- [ ] **Step 1: README "Steam Game Mode".** Write it from the app's behaviour, not from memory: download the AppImage; run it once on the desktop (Desktop Mode) to sign in, or sign in from the couch later; choose "Add to Steam" in harakiri (library or Settings), which adds the shortcut with its artwork and the launcher that clears Steam's overlay preload; switch to Game Mode and start harakiri from the library; turn on HDR in Steam's display settings for HDR at the TV; harakiri updates itself. Then two "if" steps from #20, marked as not yet verified: Game Resolution: Native for a 4K output, and the 120 Hz recipe. Read `apps/desktop/src/main/host/steam/` and the Settings screen for the exact names the UI uses.
- [ ] **Step 2: PRD and CLAUDE.md** as listed. Keep the PRD's voice and structure; move, do not duplicate.
- [ ] **Step 3: Run** `mise run check` (lint-private and fmt on the docs). Expected: pass.
- [ ] **Step 4: Commit** `docs: name Steam Game Mode on Bazzite as the main target`.

## Manual verification (owner, HTPC)

`mise run htpc:check` on the HTPC, every item passing, its result file attached to #20. A fresh Bazzite user account follows only the README's "Steam Game Mode" section and plays a film from the couch. Then #20 closes, and the epic with it.
