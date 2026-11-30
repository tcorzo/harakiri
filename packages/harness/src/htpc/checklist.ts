import type { RunLogFacts } from "./run-log";

/**
 * One check only the HTPC can do. `auto` reads the run log and returns why the log disagrees, or
 * null when it agrees; the owner's answer still decides, and the log is evidence.
 */
export interface ChecklistItem {
  readonly id: string;
  /** The phase (or issue) that deferred the check here. */
  readonly phase: string;
  readonly text: string;
  readonly auto?: (facts: RunLogFacts) => string | null;
}

const FEL_FACT = "Dolby Vision with its enhancement layer mapped to HDR10";

const first = (...reasons: (string | null)[]): string | null =>
  reasons.find((reason) => reason !== null) ?? null;

const displayText = (facts: RunLogFacts): string =>
  facts.display === undefined
    ? "mpv logged no Display 0 line"
    : `Display 0 (${facts.display.name}) is ${facts.display.width}×${facts.display.height} @ ${facts.display.fps} FPS`;

const noDowngrade = (facts: RunLogFacts): string | null =>
  facts.downgrades.length === 0 ? null : `Playing below best: ${facts.downgrades.join(" ")}`;

/**
 * The checks Phases 1 to 10 deferred to the HTPC, and #20's open items, in the order to do them:
 * the README's own flow, from a fresh install in Desktop Mode, through one switch to Game Mode.
 * Each item's text states what it needs first.
 */
export const checklist: readonly ChecklistItem[] = [
  {
    id: "updater",
    phase: "1",
    text: "In Desktop Mode, from a fresh start: harakiri not in Steam (remove its shortcut) and signed out (Settings). Open Steam, then start the AppImage under test (the latest release's; on a rerun for `update`, the one this pass checked) from where it will stay, say `~/Applications`: it starts, and the updater logs no ERR",
    auto: (facts) =>
      facts.updaterErrors.length === 0
        ? null
        : `the updater logged ${facts.updaterErrors.length} error(s), the first: ${facts.updaterErrors[0]}`,
  },
  {
    id: "add-to-steam",
    phase: "10",
    text: `Still in Desktop Mode: sign in to your server, then choose "Add to Steam" on the library's card or in Settings (the card stays away once you chose "Not now"). It adds harakiri with its artwork, without a Steam restart, and Steam keeps the script as the target`,
  },
  {
    id: "desktop-sign-in",
    phase: "5, 10",
    text: "Switch to Game Mode (the SSH session stays) and start harakiri from Steam: the first launch opens on the library, with no second sign-in. This fails until the owner decides how a desktop sign-in carries into Game Mode (the PRD's open questions)",
  },
  {
    id: "keyring",
    phase: "5",
    text: `In Game Mode: if harakiri asked to sign in, sign in with the gamepad. Quit, then start it from Steam again: it opens on the library, and Settings shows "Signed in on this device without a keyring"`,
  },
  {
    id: "gpu",
    phase: "10",
    text: "Started from the shortcut, the UI is GPU-rendered",
    auto: (facts) =>
      first(
        facts.gpuProcessGone === 0
          ? null
          : `Electron's GPU process died ${facts.gpuProcessGone} time(s)`,
        facts.softwareCompositing === undefined
          ? null
          : `Chromium composites in software (gpu_compositing ${facts.softwareCompositing})`
      ),
  },
  {
    id: "steam-running",
    phase: "10",
    text: `Play a film: Steam shows harakiri as running, and its "Stop" closes harakiri and mpv. Then start harakiri from Steam again`,
  },
  {
    id: "quick-access",
    phase: "10",
    text: "While a film plays, the Quick Access menu opens over harakiri and mpv",
  },
  {
    id: "overlay",
    phase: "8",
    text: "While a film plays, the Steam overlay does not draw over mpv (expected: mpv starts without `LD_PRELOAD`); say whether that matters",
  },
  {
    id: "bundled-mpv",
    phase: "8",
    text: "No distrobox wrapper on `PATH`; the last play used the bundled mpv 0.42",
    auto: (facts) =>
      first(
        facts.mpvBinary?.endsWith("resources/mpv/mpv") === true
          ? null
          : `mpv started from ${facts.mpvBinary ?? "nowhere: no Starting mpv line"}, not the bundle`,
        facts.mpvVersion?.startsWith("mpv v0.42.") === true
          ? null
          : `mpv reports ${facts.mpvVersion ?? "no version"}, not mpv v0.42`
      ),
  },
  {
    id: "truehd",
    phase: "2, 8",
    text: "Play a TrueHD film: the receiver shows Dolby TrueHD",
    // mpv's command line says what the play started with; a step-down over IPC later shows only
    // as a downgrade.
    auto: (facts) => {
      if (facts.audioSpdif === undefined) {
        return "mpv's command line has no --audio-spdif: it bitstreams nothing";
      }

      return first(
        facts.audioSpdif.split(",").includes("truehd")
          ? null
          : `mpv may bitstream only ${facts.audioSpdif}`,
        noDowngrade(facts)
      );
    },
  },
  {
    id: "hdr-on",
    phase: "6",
    text: "Turn on HDR in Steam's display settings and play an HDR10 film: it reaches the TV as HDR (the TV's banner), and the player shows no downgrade",
    auto: (facts) =>
      first(
        facts.colorspaceHint === "yes"
          ? null
          : `mpv's --target-colorspace-hint is ${facts.colorspaceHint ?? "missing"}, not yes`,
        noDowngrade(facts)
      ),
  },
  {
    id: "hdr-off",
    phase: "6",
    text: `Turn off HDR in Steam's display settings and play an HDR10 film: the player reports "The display takes SDR only". Turn HDR back on`,
  },
  {
    id: "scaled",
    phase: "6, #20",
    text: `Play a 4K film: the log has mpv's \`Display 0 (…)\` line, and on a 1080p output the player shows "Scaled down to 1920×1080 by the output"`,
    auto: (facts) => (facts.display === undefined ? displayText(facts) : null),
  },
  {
    id: "game-resolution",
    phase: "#20",
    text: "Set Steam → harakiri → Properties → Game Resolution to Native, then quit harakiri and start it again from Steam (Steam applies it only at launch), and play a 4K film: the output is 4K (not yet verified)",
    auto: (facts) => (facts.display?.width === 3840 ? null : displayText(facts)),
  },
  {
    id: "refresh",
    phase: "#20",
    text: "`CUSTOM_REFRESH_RATES=60,120` and Refresh Rate 120 in Quick Access give a 120 Hz signal on the TV's own info (not yet verified)",
  },
  {
    id: "fel",
    phase: "9",
    text: `Play a DV 7 FEL title: "${FEL_FACT}", no "enhancement layer dropped", NVDEC`,
    auto: (facts) =>
      first(
        facts.facts.includes(FEL_FACT)
          ? null
          : `the player reports ${facts.facts.length === 0 ? "no facts" : facts.facts.join(" · ")}`,
        facts.downgrades.some((downgrade) => downgrade.includes("enhancement layer"))
          ? `Playing below best: ${facts.downgrades.join(" ")}`
          : null,
        facts.hwdec === "nvdec" || facts.hwdec === "nvdec-copy"
          ? null
          : `mpv decodes with ${facts.hwdec ?? "no hardware decoder"}, not NVDEC`
      ),
  },
  {
    id: "update",
    phase: "1, 10",
    text: `Answered on a rerun after the next release: on a first pass there is no newer release, so answer no. On the rerun, start the AppImage the first pass checked, now the older one, from Steam in Game Mode, and let it download the update. Choose "Restart to update" in Settings: harakiri comes back, and Steam still shows it running. Quit, then start it from Steam again: the Shows line names the new version`,
    auto: (facts) =>
      facts.appVersion === undefined ? "the run log names no harakiri version" : null,
  },
];

/** One line of what the log shows, for the owner to read next to the question. */
export const logSummary = (facts: RunLogFacts): string =>
  [
    `harakiri ${facts.appVersion ?? "of no version"}`,
    `mpv ${facts.mpvBinary ?? "not started"}${facts.mpvVersion === undefined ? "" : ` (${facts.mpvVersion})`}`,
    displayText(facts),
    `hwdec ${facts.hwdec ?? "none"}`,
    `colorspace hint ${facts.colorspaceHint ?? "none"}`,
    `spdif ${facts.audioSpdif ?? "none"}`,
    `facts ${facts.facts.length === 0 ? "none" : facts.facts.join(" · ")}`,
    `downgrades ${facts.downgrades.length === 0 ? "none" : facts.downgrades.join(" ")}`,
    `GPU process gone ${facts.gpuProcessGone}×`,
    `software compositing ${facts.softwareCompositing ?? "none"}`,
  ].join("; ");
