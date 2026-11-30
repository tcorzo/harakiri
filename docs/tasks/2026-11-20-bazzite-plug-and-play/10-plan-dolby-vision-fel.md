# Dolby Vision 7 Enhancement Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** harakiri applies the Dolby Vision profile 7 full enhancement layer (FEL) through its own mpv build, and says so from what mpv reports. A layer that does not reach the picture is a reported downgrade with its reason.

**Architecture:** mpv 0.42 on `vo=gpu-next` already applies the layer by default. Phase 9 adds the observation: the watcher reads mpv's `vo-passes` and `track-list`, and routes mpv's enhancement-layer warnings, and the fidelity engine turns those into the picture fact and a downgrade. Jellyfin's `DOVIWithEL` stays only as the expectation that a layer exists.

**Tech Stack:** TypeScript 7, zod, ts-pattern, vitest; harakiri's mpv build (mpv 0.42.0, libplacebo 7.387.0, FFmpeg 9.0.2); the dev/vm guest (KWin virtual, lavapipe) for the platform tier.

**Spec:** `docs/tasks/2026-11-20-bazzite-plug-and-play/03-structure-outline-bazzite-plug-and-play.md` (Phase 9) and `docs/research/09-dv7-fel-in-mpv.md` (the research, which replaces the outline's open question "mpv's DV FEL report"). The PRD decides scope.

## Global Constraints

- Fidelity decisions live in `packages/fidelity`. Every new case gets a scenario in `packages/fidelity/src/scenarios.ts`, then `mise run fidelity:table`, and the diff of `docs/fidelity/compatibility.md` is reviewed as the behaviour change.
- The desktop watcher only reports what mpv shows and applies the engine's actions.
- No feature code names a platform (`scripts/lint-host.ts`).
- Tests run the real thing where it is cheap and assert literal values. Tests never skip; a test that needs FATE samples or the guest lives in a tier file and throws naming the mise task.
- Bound heavy processes with `scripts/bounded.sh`; vitest `--maxWorkers=2`.
- No workstation paths, owner domains or library titles in tracked files.
- mpv keeps `vo=gpu-next`; harakiri never passes `vf=format:enhancement-layer=no` or `dolbyvision=no`.
- The observation strings, from the research: the composing pass has `enhancement layer` in its `vo-passes` `fresh[i].desc`; the split layer is a `track-list` video entry with `dependent: true`, `title: "Dolby Vision enhancement layer"`, shown only with `--show-dependent-tracks=yes`.
- mpv's enhancement-layer warnings (exact text, from the research):
  - `'dovi_split' BSF not available in libavcodec; rendering base layer only.` (prefix `mkv` or `lavf`)
  - `Failed to set up enhancement-layer decoder; rendering base layer only.`
  - `Failed to set up enhancement-layer pairing.`
  - `Failed setting up enhancement layer; rendering base layer only.` (prefix `vo/gpu-next`)
  - libplacebo's error `Failed sampling enhancement layer; falling back to base-layer-only rendering` (prefix `vo/gpu-next/libplacebo`, level `error`)

## Review Focus

1. **A real FEL film whose first frames carry trivial NLQ.** libplacebo composes the layer per frame, so the first samples can lack the pass. Expect: the watcher waits a whole window (10 samples with a frame on screen) before it calls the layer absent, and one sample with the pass marks it applied for good. → Task 3 test `a pass seen once marks the layer applied, whatever later samples show`, and `no pass in a whole window means no layer to apply`.
2. **libplacebo's sampling error steps the renderer down.** Today every non-warn `vo` line counts as a renderer error. Expect: the enhancement-layer error only drops the layer and leaves Vulkan in place. → Task 3 test `libplacebo's enhancement-layer error drops the layer, not the renderer`.
3. **`show-dependent-tracks=yes` breaks the renderer step-down.** `setRenderer` reselects the first video track; with dependent tracks shown it could pick the layer. Expect: it skips `dependent: true` entries. → Task 3 test `a renderer step-down reselects the base layer, never the dependent layer`.
4. **The legacy OpenGL renderer drops the layer silently.** `vo=gpu` composes no layer and logs nothing. Expect: stepping down to `opengl-legacy` on a source with a layer adds the enhancement-layer downgrade without any observation. → Task 2 scenario `HDR display, only the legacy OpenGL renderer` on the FEL picture.
5. **A file without a layer (profile 8.1, HDR10) or a server transcode reports a layer.** Expect: no enhancement-layer fact or downgrade unless the played picture expects a layer, and the watcher does not read `vo-passes` for it. → Task 2 test `a picture without a layer ignores enhancement-layer observations`; Task 3 test `a file without a layer never reads vo-passes`.

---

### Task 1: Pin what mpv reports about the layer, in the guest

The research ran these probes by hand. This task commits them as a platform test, so a later mpv or libplacebo that renames the pass fails here and not in the living room.

**Files:**

- Create: `packages/mpv/src/dovi-fel.platform.test.ts`
- Add: `docs/research/09-dv7-fel-in-mpv.md` (already written, untracked)
- Modify: `docs/tasks/2026-11-20-bazzite-plug-and-play/03-structure-outline-bazzite-plug-and-play.md` (the open question "mpv's DV FEL report": resolved, link the research)

**Interfaces:**

- Consumes: `bundledMpv()` (`packages/mpv/src/bundle.ts`), `spawnMpv` and `MpvClient.getProperty` (`packages/mpv`), the FATE sample `dovi-p7-hvce.mkv` (`packages/harness/src/corpus/fate.ts`, id `fate-dv-p7-fel`) under `HARAKIRI_FATE_DIR` (default `.cache/fate`).
- Produces: nothing other tasks import. It pins the strings Task 3 reads.

- [ ] **Step 1: Write the test.** One `describe("Dolby Vision 7 FEL in harakiri's mpv")`, with a `beforeAll` that starts `kwin_wayland --virtual --no-lockscreen --socket <unique> --width 1920 --height 1080` (as `apps/desktop/e2e/headless.sh:10-19` does) and waits for its socket, and an `afterAll` that stops it. Each run spawns the bundled mpv with `WAYLAND_DISPLAY=<socket>`, no `DISPLAY`, and `--vo=gpu-next --gpu-api=vulkan --gpu-context=waylandvk --hwdec=no --ao=null --pause --keep-open=always --show-dependent-tracks=yes` on the sample, waits for the first frame (`video-params` present), then reads properties. The sample's absence throws `HARAKIRI_FATE_DIR has no dovi-p7-hvce.mkv: run mise run media:fetch-fate`. Tests:
  - `splits the layer into a dependent track`: `track-list` has exactly one entry with `dependent: true`, and it has `type: "video"`, `title: "Dolby Vision enhancement layer"`, `"dolby-vision-profile": 7`, `"demux-w": 1920`.
  - `reshapes with the RPU`: `video-params/colormatrix` is `"dolbyvision"`.
  - `composes the layer on gpu-next`: some `vo-passes.fresh[i].desc` contains `"enhancement layer"`.
  - `composes nothing with the layer turned off`: with `--vf=format:enhancement-layer=no` added, no `fresh` desc contains it, and `screenshot-to-file <tmp>/off.png video` differs byte-wise from the composed run's PNG. Commit no hash.
  - `composes nothing on the legacy renderer`: with `--vo=gpu --gpu-api=opengl --gpu-context=wayland`, no `fresh` desc contains it.
    Bound each mpv at 3G (`scripts/bounded.sh` or the same cgroup the tier runs in); one 4K frame on lavapipe takes under 2 s.
- [ ] **Step 2: Run it in the guest.** `mise run test:platform` (or `dev/vm/guest.sh exec -- bun x vitest run --config vitest.tiers.config.ts --project 'platform:mpv' --maxWorkers=2 packages/mpv/src/dovi-fel.platform.test.ts`). Expected: 5 passed. If `kwin_wayland` or the Vulkan device differs in the guest, fix the test's start-up, not the assertions.
- [ ] **Step 3: Commit** `test(mpv): pin how harakiri's mpv reports the Dolby Vision 7 enhancement layer` with the research doc and the outline's resolved open question.

### Task 2: The engine knows the enhancement layer

**Files:**

- Modify: `packages/fidelity/src/model.ts`, `packages/fidelity/src/picture.ts`, `packages/fidelity/src/engine.ts`, `packages/fidelity/src/scenarios.ts`, `packages/fidelity/src/engine.test.ts`
- Regenerate: `docs/fidelity/compatibility.md` (`mise run fidelity:table`)
- Modify: `packages/jellyfin/src/fidelity.ts`, `packages/jellyfin/src/fidelity.test.ts`, `apps/desktop/src/main/player/fidelity-input.ts`, `apps/desktop/src/main/player/fidelity-input.test.ts`, `packages/harness/src/corpus/catalog.ts` (its two "base layer" mentions follow the new wording)

**Interfaces:**

- Produces (Task 3 relies on these):
  - `PictureSource` gains `readonly enhancementLayer: boolean` (the file is expected to carry a profile 7 layer). `label` for Dolby Vision is `"Dolby Vision"` in every case; the "base layer" label goes.
  - `Observation` gains `{ readonly kind: "enhancementLayer"; readonly layer: "applied" | "dropped" | "none" }`. `none` means mpv split the layer and composes nothing (an MEL, or NLQ that is the identity): nothing was lost.
  - `DowngradeReason` gains `{ readonly kind: "enhancementLayerDropped" }`.
  - `PictureWorld` gains `readonly enhancementLayer: "unknown" | "applied" | "dropped" | "none"`, `"unknown"` at start and again after every `rendererFailed`.
- Consumes from Jellyfin: `PictureClass` for Dolby Vision replaces `playback: "complete" | "base-layer-only"` with `enhancementLayer: boolean` (true for `DOVIWithEL` and `DOVIWithELHDR10Plus`).

- [ ] **Step 1: Write the failing engine tests** in `engine.test.ts`, each with literal facts and downgrades. FEL source = `{ range: "Dolby Vision", label: "Dolby Vision", enhancementLayer: true }`, HDR display, Vulkan:
  - `the layer is not claimed until mpv shows it`: before any `enhancementLayer` observation the fact is `{ text: "Dolby Vision mapped to HDR10", state: "mapped" }` and there is no downgrade.
  - `an applied layer is in the fact`: after `{ kind: "enhancementLayer", layer: "applied" }`, fact `"Dolby Vision with its enhancement layer mapped to HDR10"`, no downgrade.
  - `a dropped layer is a downgrade`: after `layer: "dropped"`, fact `"Dolby Vision base layer mapped to HDR10"`, one downgrade `{ leg: "picture", from: "Dolby Vision with its enhancement layer mapped to HDR10", to: "Dolby Vision base layer mapped to HDR10", reason: { kind: "enhancementLayerDropped" }, message: "The enhancement layer did not reach the picture, so only the Dolby Vision base layer plays." }`.
  - `no layer to apply is not a downgrade`: after `layer: "none"`, fact `"Dolby Vision mapped to HDR10"`, no downgrade.
  - `the legacy renderer drops the layer`: two `rendererFailed` (Vulkan → OpenGL → `opengl-legacy`): the downgrades include the enhancement-layer one above, with no `enhancementLayer` observation, alongside the existing renderer downgrade.
  - `a picture without a layer ignores enhancement-layer observations`: an HDR10 source and a DV source with `enhancementLayer: false`, each fed `layer: "dropped"`: facts and downgrades equal those before the observation.
  - `a step-down forgets what the old renderer composed`: `applied`, then `rendererFailed` (to OpenGL on gpu-next): the world's layer is `"unknown"` again.
- [ ] **Step 2: Run** `scripts/bounded.sh test 3G -- bun x vitest run packages/fidelity --maxWorkers=2`. Expected: the new tests fail on the missing fields.
- [ ] **Step 3: Implement.** `learn` handles `enhancementLayer` only when the played picture has `enhancementLayer: true`; `rendererFailed` resets the world's layer to `"unknown"`. `picturePlan` composes the layer state into the fact text and returns the enhancement-layer downgrade when the layer is `"dropped"` or the renderer is `opengl-legacy` with a layer expected. A plan can now carry two picture downgrades (renderer and layer); make `PictureResult.downgrade` a list or add the layer downgrade beside it in `fidelityView`, whichever keeps `fidelityView` flat. Tone-mapped facts keep the layer wording (`"Dolby Vision with its enhancement layer tone-mapped to SDR"`).
- [ ] **Step 4: Scenarios.** In `scenarios.ts`, `pictures` replaces `{ range: "Dolby Vision", label: "Dolby Vision base layer" }` with `{ range: "Dolby Vision", label: "Dolby Vision", enhancementLayer: true }`, and every other picture gets `enhancementLayer: false`. Add displays: `"HDR display, Vulkan, enhancement layer applied"`, `"… dropped"`, `"… nothing to apply"` (`displayTarget` HDR plus the matching `enhancementLayer` observation), and make sure the existing legacy-OpenGL display covers the FEL picture. Run `mise run fidelity:table` and read the diff of `docs/fidelity/compatibility.md`: only DV-with-layer rows and the new displays may change.
- [ ] **Step 5: Jellyfin and the input adapter.** `packages/jellyfin/src/fidelity.ts`: `enhancementLayer: boolean` replaces `playback`; `pictureLabel` and `pictureSignal` stop saying "base layer" (a DV 7 file is "Dolby Vision", and its signal "Dolby Vision mapped to HDR10"). `fidelity-input.ts` `pictureSource` passes `enhancementLayer` through and labels every DV picture `"Dolby Vision"`. Update the literal expectations in `packages/jellyfin/src/fidelity.test.ts` and `fidelity-input.test.ts`.
- [ ] **Step 6: Run** `scripts/bounded.sh test 4G -- bun x vitest run packages/fidelity packages/jellyfin apps/desktop/src/main/player/fidelity-input.test.ts packages/harness --maxWorkers=2` and `mise run typecheck`. Expected: all pass.
- [ ] **Step 7: Commit** `feat(fidelity): report whether the Dolby Vision 7 enhancement layer reaches the picture`.

### Task 3: The watcher reads the layer from mpv

**Files:**

- Modify: `packages/mpv/src/args.ts` and its test (`show-dependent-tracks=yes` in `buildPlaybackArgs`)
- Modify: `apps/desktop/src/main/player/fidelity-watch.ts`, `apps/desktop/src/main/player/fidelity-watch.test.ts`
- Modify: `apps/desktop/src/main/player/playback.ts` (log routing) and its unit test, if one covers the routing; otherwise put the routing in a pure function `routeMpvLog(log): "audioOutput" | "renderer" | "enhancementLayer" | null` next to the watcher and test that.

**Interfaces:**

- Consumes: Task 2's `Observation` `enhancementLayer` and `PictureSource.enhancementLayer`.
- Produces: `FidelityWatch.enhancementLayerWarning(): void`, called for each enhancement-layer warning or error mpv logs.

- [ ] **Step 1: Write the failing tests** in `fidelity-watch.test.ts` with its fake mpv (extend it with `vo-passes` and `track-list` values). FEL source, Vulkan, a frame on screen:
  - `a pass seen once marks the layer applied, whatever later samples show`: one sample with `vo-passes` `{ fresh: [{ desc: "color decoding, reshaping, enhancement layer" }], redraw: [] }`, then samples without it: the view's fact is `"Dolby Vision with its enhancement layer mapped to HDR10"` throughout.
  - `no pass in a whole window means no layer to apply`: 10 samples whose `fresh` is non-empty and never has the pass, with the dependent layer in `track-list`: the fact is `"Dolby Vision mapped to HDR10"`, no downgrade.
  - `no pass and no dependent track means the layer was dropped`: the same 10 samples with no `dependent: true` entry: the enhancement-layer downgrade.
  - `samples with no frame do not count`: `fresh: []` samples do not advance the window.
  - `an enhancement-layer warning drops the layer`: `enhancementLayerWarning()` then one sample: the downgrade, immediately.
  - `a renderer step-down reselects the base layer, never the dependent layer`: `track-list` lists the dependent layer first; after `rendererFailed` the watcher sets `vid` to the base layer's id.
  - `a file without a layer never reads vo-passes`: an HDR10 source: the fake records no `vo-passes` read.
  - In the routing test: `libplacebo's enhancement-layer error drops the layer, not the renderer` (prefix `vo/gpu-next/libplacebo`, level `error`, the exact text) → `"enhancementLayer"`; each of the four warnings in Global Constraints → `"enhancementLayer"`; an unrelated `vo` error → `"renderer"`; an `ao` warning → `"audioOutput"`; an unrelated `vo` warning → `null`.
- [ ] **Step 2: Run** `scripts/bounded.sh test 3G -- bun x vitest run apps/desktop/src/main/player packages/mpv/src/args.test.ts --maxWorkers=2`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** In `sample`, after the display target, when the played picture expects a layer and the renderer is on `gpu-next`: read `vo-passes` (zod: `{ fresh: { desc: string }[] }`, extra keys allowed), count only samples with a non-empty `fresh`, send `applied` on the first pass seen, and after a window of 10 counted samples without one read `track-list` (with `dependent` optional in the schema) and send `none` or `dropped`. Reset the window on a renderer change. `setRenderer` picks the first video track that is not `albumart` and not `dependent`. In `playback.ts`, route the enhancement-layer lines before the `vo` rule. Add `["show-dependent-tracks", "yes"]` to `buildPlaybackArgs` and its literal test.
- [ ] **Step 4: Run** the Step 2 command, then `mise run check`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(player): read the Dolby Vision 7 enhancement layer from mpv`.

### Task 4: The PRD says it, and e2e proves the app end to end

**Files:**

- Modify: `docs/PRD.md` (lines 103, 110, 177, 187: DV 7 FEL is in scope and reported; out of scope keeps only a native DV signal; the open question about shipping an own mpv build is resolved)
- Modify: `CLAUDE.md` only if a rule or command changed (none expected)
- Optional, if the e2e corpus can carry it: an e2e assertion that the FATE FEL title, played in the guest, shows `"Dolby Vision with its enhancement layer mapped to HDR10"` in the player's facts. The FATE tier already adds its files to the corpus (`mise run media:gen`). If the corpus or Jellyfin cannot classify the FATE file as `DOVIWithEL`, record that in the report instead of forcing it.

- [ ] **Step 1: Edit the PRD.** Keep its voice. The 21 DV 7 files are no longer "degraded" by default; they are degraded only when the player reports the layer dropped.
- [ ] **Step 2: Run** `mise run check` and, if the e2e assertion was added, `mise run e2e`. Expected: pass.
- [ ] **Step 3: Commit** `docs(prd): bring the Dolby Vision 7 enhancement layer into scope`.

## Manual verification (owner, HTPC)

On the HTPC, a DV 7 FEL title from the library plays with the fact "Dolby Vision with its enhancement layer mapped to HDR10" and no "enhancement layer" downgrade, with hardware decoding (NVDEC). This joins the Phase 11 HTPC checklist.
