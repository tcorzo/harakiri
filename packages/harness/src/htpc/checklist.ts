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

/** The checks Phases 1 to 10 deferred to the HTPC, and #20's open items, in the order to do them. */
export const checklist: readonly ChecklistItem[] = [
  {
    id: "updater",
    phase: "1",
    text: "The AppImage from the release starts, and the updater logs no ERR",
    auto: (facts) =>
      facts.updaterErrors.length === 0
        ? null
        : `the updater logged ${facts.updaterErrors.length} error(s), the first: ${facts.updaterErrors[0]}`,
  },
  {
    id: "truehd",
    phase: "2, 8",
    text: "A TrueHD film shows Dolby TrueHD on the receiver",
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
    id: "keyring",
    phase: "5",
    text: "In Game Mode: sign in, quit, launch again: harakiri opens on the library; Settings shows the no-keyring line",
  },
  {
    id: "hdr-on",
    phase: "6",
    text: "With Steam's HDR on, an HDR10 film reaches the TV as HDR (TV banner) and the player shows no downgrade",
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
    text: `With Steam's HDR off, the player reports "The display takes SDR only"`,
  },
  {
    id: "scaled",
    phase: "6, #20",
    text: `The output size: \`Display 0 (…)\` in the log; a 1080p output on a 4K TV shows "Scaled down to 1920×1080 by the output"`,
    auto: (facts) => (facts.display === undefined ? displayText(facts) : null),
  },
  {
    id: "game-resolution",
    phase: "#20",
    text: "Steam → harakiri → Properties → Game Resolution: Native gives a 4K output (not yet verified)",
    auto: (facts) => (facts.display?.width === 3840 ? null : displayText(facts)),
  },
  {
    id: "refresh",
    phase: "#20",
    text: "`CUSTOM_REFRESH_RATES=60,120` and Refresh Rate 120 in Quick Access give a 120 Hz signal on the TV's own info (not yet verified)",
  },
  {
    id: "bundled-mpv",
    phase: "8",
    text: "No distrobox wrapper on `PATH`; the run uses the bundled mpv 0.42",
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
    id: "fel",
    phase: "9",
    text: `A DV 7 FEL title: "${FEL_FACT}", no "enhancement layer dropped", NVDEC`,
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
    id: "add-to-steam",
    phase: "10",
    text: `Desktop Mode and Game Mode: "Add to Steam" adds harakiri with its artwork, without a Steam restart; Steam keeps the script as the target`,
  },
  {
    id: "desktop-sign-in",
    phase: "5, 10",
    text: "Signed in on the desktop and added to Steam: the first Game Mode launch asks to sign in once more, and the launch after that opens on the library",
  },
  {
    id: "gpu",
    phase: "10",
    text: "From the shortcut, the UI is GPU-rendered",
    auto: (facts) =>
      facts.gpuProcessGone === 0
        ? null
        : `Electron's GPU process died ${facts.gpuProcessGone} time(s)`,
  },
  {
    id: "steam-running",
    phase: "10",
    text: `Steam shows harakiri as running; "Stop" closes harakiri and mpv`,
  },
  {
    id: "quick-access",
    phase: "10",
    text: "The Quick Access menu opens over harakiri and mpv",
  },
  {
    id: "overlay",
    phase: "8",
    text: "The Steam overlay does not draw over mpv (expected: mpv starts without `LD_PRELOAD`); say whether that matters",
  },
];

/** One line of what the log shows, for the owner to read next to the question. */
export const logSummary = (facts: RunLogFacts): string =>
  [
    `mpv ${facts.mpvBinary ?? "not started"}${facts.mpvVersion === undefined ? "" : ` (${facts.mpvVersion})`}`,
    displayText(facts),
    `hwdec ${facts.hwdec ?? "none"}`,
    `colorspace hint ${facts.colorspaceHint ?? "none"}`,
    `spdif ${facts.audioSpdif ?? "none"}`,
    `facts ${facts.facts.length === 0 ? "none" : facts.facts.join(" · ")}`,
    `downgrades ${facts.downgrades.length === 0 ? "none" : facts.downgrades.join(" ")}`,
    `GPU process gone ${facts.gpuProcessGone}×`,
  ].join("; ");
