# 09. Dolby Vision profile 7 FEL in harakiri's mpv: how to tell it was applied

Researched 2026-11-29. Question (Phase 9 of the Bazzite epic, open question "mpv's DV FEL report"): through which property or log line does harakiri's mpv (mpv 0.42.0, libplacebo 7.387.0, FFmpeg 9.0.2) say that the Dolby Vision profile 7 full enhancement layer (FEL) was applied to the picture, what makes it not applied, and can a headless run observe it?

Sources are the exact tarballs that `mpv/fetch.sh` pins (`.cache/mpv/src`). Paths below are relative to each tarball's root. `[exp]` marks a result from running the bundled binary.

## Summary

1. **No property says "EL applied" directly, but `vo-passes` does in practice.** When libplacebo composes the EL, the fresh-frame shader pass that decodes colour carries the description `enhancement layer` (`src/renderer.c:1723`). `vo-passes/fresh/N/desc` then reads `ortho (horiz) upscaling (lanczos), color decoding, reshaping, …, enhancement layer`. When the EL is not composed, no pass desc contains `enhancement layer` [exp]. `video-params`, `video-out-params`, `video-dec-params` and `track-list` say nothing about EL composition. No log line at `warn` or above confirms success; several `warn` lines report failures.
2. **No option is needed. The EL is applied by default on `vo=gpu-next`** (Vulkan or OpenGL), with software decoding, `nvdec`, `nvdec-copy` and `vulkan` hwdec [exp]. It is not applied with `vo=gpu` (silently), with `--vf=format:enhancement-layer=no` or `dolbyvision=no`, for an MEL file (nothing to apply), for a dual-track MP4 (mpv does not pair the tracks), or when one of the set-up steps fails (each logs a warning). harakiri passes `vo=gpu-next`, `gpu-api=vulkan`, `hwdec=auto-safe` and no `--vf` (`packages/mpv/src/args.ts:54-57`), so its default path applies FEL. Its `opengl-legacy` fallback (`vo=gpu`) drops it.
3. **mpv inserts FFmpeg 9's `dovi_split` BSF itself**, in the demuxer, for any HEVC stream whose DV configuration record has both `bl_present_flag` and `el_present_flag` and that is not already part of a track group. It runs the BSF in `mode=el` to cut the EL NALs (type 63) into a virtual dependent track, which a second decoder decodes. The HEVC decoder ignores type 63 NALs and exports the RPU (type 62) as frame side data.
4. **Yes, headless works and is trustworthy for the composition question.** Under a nested `kwin_wayland --virtual` with lavapipe, `vo-passes` shows the `enhancement layer` pass, and a `screenshot-to-file … video` PNG differs between EL on and off. The same file with an MEL RPU renders byte-identical to FEL with the EL turned off. This proves libplacebo composes the EL. It does not prove the result looks right on a TV, and it says nothing about VAAPI, which this machine cannot run.

## 1. How mpv 0.42 handles a profile 7 file

The path has four stages. Each one can drop the EL.

### Demuxer: find the EL

- `demux_mkv` sets `dv_el_present = bl_present_flag && el_present_flag` from the `dvcC`/`dvvC` block addition (`demux/demux_mkv.c:1826-1830`) and creates the splitter when it is set (`demux/demux_mkv.c:1852-1854`). `demux_lavf` does the same from `AV_PKT_DATA_DOVI_CONF` (`demux/demux_lavf.c:825-833`) and creates the splitter in `detect_dovi_split_streams` for any such stream that is not already in a group (`demux/demux_lavf.c:1444-1457`).
- Dual-track files take another route. `demux_mkv` pairs a profile 7 EL track with the single other HEVC track (`pair_dovi_tracks`, `demux/demux_mkv.c:2300-2342`). `demux_lavf` pairs the tracks of an `AV_STREAM_GROUP_PARAMS_DOLBY_VISION` stream group (`demux/demux_lavf.c:1431`). In both cases the EL track becomes `dependent_track`.
- `mp_dovi_split_create` (`demux/dovi_split.c:51-140`) only accepts HEVC. It looks up the `dovi_split` BSF and, if libavcodec lacks it, logs at `warn` "Dolby Vision EL: 'dovi_split' BSF not available in libavcodec; rendering base layer only." (`demux/dovi_split.c:58-63`). It sets `mode=el` (`:88`), creates a virtual HEVC stream titled `Dolby Vision enhancement layer` with `dependent_track = true` (`:96-123`), groups it with the BL (`:126-130`), and logs at `v` "Dolby Vision Profile 7 splitter: BL stream %d, virtual EL stream %d (dependent_track)." (`:132-134`). Each BL packet is copied through the BSF, and the EL packet gets the BL's timestamps (`:154-205`).
- Dependent tracks are hidden from `track-list` unless `--show-dependent-tracks=yes` (`DOCS/man/options.rst:147-153`, `DOCS/interface-changes.rst:142-144`). When shown, the EL track has `dependent: true` and `selected: false`, even while it is being decoded [exp]. The demuxer selects it with its BL (`demux/demux.c:4304-4329`), so `selected` says nothing.

### Decoder and pairing filter: attach the EL to each BL frame

- `player/loadfile.c:1661-1669` (`update_vo_chain_el_pair`) and `filters/f_output_chain.c:415-440` add an `el_pair` filter at the tail of the video filter chain when the selected video track has a dependent sibling. If it cannot be created, mpv logs at `warn` "Failed to set up enhancement-layer pairing." (`filters/f_output_chain.c:432`).
- `filters/f_enhancement_pair.c` runs a second decoder for the EL (`:228-236`). If that fails, it logs at `warn` "Failed to set up enhancement-layer decoder; rendering base layer only." (`:232-233`). It matches BL and EL frames by PTS and sets `mpi->enhancement_layer` (`:151-161`). A BL frame with no EL partner is emitted alone, logged only at `v` as "emitting BL %.6f alone (…)" (`:172-181`).
- `--vf=format:enhancement-layer=no` sets `no_enhancement_layer`, and the pairing filter then frees the EL frame (`video/filter/vf_format.c:194-198`, `filters/f_enhancement_pair.c:155-156`). The option is documented in `DOCS/man/vf.rst:327-331` and was added in 0.42 (`DOCS/interface-changes.rst:85`). Its default is `yes`. `--vf=format:dolbyvision=no` strips the RPU, which also stops composition (see the libplacebo gate below).
- The EL decoder is a normal `mp_decoder_wrapper`, so it uses the same `--hwdec` as the BL. With `hwdec=nvdec` the log shows two "Using hardware decoding (nvdec)." lines, the first for the 1920x1080 EL [exp]. `hwdec-current` reports only the BL decoder. The BL decoder reserves `MP_ENHANCEMENT_PAIR_QUEUE_MAX` extra hardware surfaces for the pairing queue (`player/video.c:196-197`, `video/decode/vd_lavc.c:957-975`).

### VO: hand the EL to libplacebo

- Only `vo_gpu_next` reads `mpi->enhancement_layer` (`video/out/vo_gpu_next.c:887-904`, `:1076-1114`). It maps a hardware EL frame through its own hwdec slot or uploads a software one. If either fails it logs at `warn` "Failed setting up enhancement layer; rendering base layer only." (`:1111-1112`).
- `vo_gpu` (`video/out/gpu/`) has no reference to `enhancement_layer` at all (grep of `video/out/gpu/*.c`). It drops the EL with no log line [exp: `vo=gpu` run below].

### libplacebo: compose it

- `pl_frame.enhancement_layer` is "currently used only for Dolby Vision Profile 7 FEL, gated by `repr.dovi->nlq_active`; ignored otherwise" (`src/include/libplacebo/renderer.h:540-545`).
- `pl_render_image` acquires the EL only when `repr.sys == PL_COLOR_SYSTEM_DOLBYVISION` and `repr.dovi->nlq_active`. Otherwise it drops the EL with no log line (`src/renderer.c:3652-3667`). The colour pass builds the EL sampler under the same condition (`src/renderer.c:2127-2135`). If the sampler fails, it logs an error, "Failed sampling enhancement layer; falling back to base-layer-only rendering". The sampler names itself `enhancement layer` (`src/renderer.c:1620-1725`, `sh_describe` at `:1723`). `pl_shader_decode_color` merges it after the DV reshaping (`src/shaders/colorspace.c:357-368`) and applies the NLQ dequantisation (`sh_dovi_compose_nlq`, `src/shaders/colorspace.c:106-170`).
- `nlq_active` is set per frame from the RPU: residuals enabled (`!disable_residual_flag`), `nlq_method_idc == LINEAR_DZ`, and NLQ parameters that are not the trivial identity (`src/include/libplacebo/utils/libav_internal.h:1011-1016`). The identity is `nlq_offset == 0`, `vdr_in_max == 1 << coef_log2_denom`, slope 0, threshold 0 (`:941-948`). An MEL carries exactly that identity, so libplacebo composes nothing for it (`src/include/libplacebo/colorspace.h:150-159`: "Ignored for MEL and non-FEL profile 7 streams").
- All of this is under `#ifdef PL_HAVE_DOVI`. The bundle builds libplacebo with `-Ddovi=enabled` (`BUILDING.txt` in the bundle).
- mpv maps `AV_FRAME_DATA_DOVI_METADATA` with `pl_map_avdovi_metadata`, which sets `repr.sys` to Dolby Vision (`video/mp_image.c:1208-1218`). So `video-params/colormatrix` is `dolbyvision` whenever an RPU reached the frame. That shows reshaping is possible, not that the EL was composed.

### FFmpeg 9 side

- `dovi_split` (`libavcodec/bsf/dovi_split.c`) has modes `bl`, `bl_rpu`, `el` and `el_rpu` (`:33-38`, `:250-255`). It is built unless `--disable-bsfs` is passed (it selects `hevcparse`, `configure:3756`). The bundle's configure line does not disable BSFs, and no "BSF not available" warning appeared in any run [exp].
- The HEVC decoder skips NAL types 62 and 63 as slices (`libavcodec/hevc/hevcdec.c:3665-3666`), parses the RPU (`:3742-3743`) and attaches it as `AV_FRAME_DATA_DOVI_RPU_BUFFER` and `AV_FRAME_DATA_DOVI_METADATA` (`:3132-3139`). This happens in the decoder, before any hwaccel, so `nvdec` and `vulkan` frames carry the RPU too [exp: `colormatrix dolbyvision` with `hw-pixelformat p010`].

## 2. Samples

The pinned FATE set has one profile 7 file: `mkv/dovi-p7-hvce.mkv`, 673 212 bytes, sha256 `3287bac8…75df` (`packages/harness/src/corpus/fate.ts:35-37`). It holds one 3840x2160 frame, with the EL NALU-interleaved in the single track (NAL types 62 ×1, 63 ×10), and a 1920x1080 EL. `dovi_tool info` calls it **FEL**: `disable_residual_flag: false`, `nlq_method_idc: LinearDeadzone`, `nlq_offset` 512, `linear_deadzone_slope` 2048. That is non-trivial NLQ, so `nlq_active` is true.

Other profile 7 files on fate-suite.ffmpeg.org (fetched to a scratch directory, not added to the repo):

| Path                   | Bytes   | sha256           | What it is                                                                               |
| ---------------------- | ------- | ---------------- | ---------------------------------------------------------------------------------------- |
| `mov/dovi-p7-hvce.mp4` | 668 126 | `67baddaf…7caaa` | The same 4K FEL frame in MP4, single track, interleaved EL                               |
| `mov/dovi-p7.mp4`      | 8 999   | `7e4b69c9…a7c79` | Dual-track: BL track 0, EL track 1 (`bl_present_flag=0`), 1080p, FEL RPU on the EL track |
| `mpegts/dovi-p7.ts`    | 10 528  | `79f74154…d0548` | The same dual-track stream in MPEG-TS                                                    |
| `mov/dovi-p81.mp4`     | 3 941   | `3313278f…71c5`  | Profile 8.1, no EL (control)                                                             |

The two dual-track 1080p files are flat test pictures. Their screenshots are byte-identical to the profile 8.1 control's, with or without the EL, so they can prove pairing, not pixels.

**No MEL sample exists on fate-suite.** I made one for the experiment: `dovi_tool -m 1 convert` turned the FEL RPU into an MEL RPU (`el_type: MEL`), and a small script put that RPU NAL into a copy of `dovi-p7-hvce.mkv` in place of the original (397 → 404 bytes) and fixed the NAL, SimpleBlock, Cluster and Segment sizes. Writing the original RPU back the same way gives a byte-identical file, which checks the script. mpv logs two `[e][mkv] Expected element … not found` lines for the stale SeekHead, then plays the file normally.

## 3. Experiments

Binary: harakiri's bundle for recipe hash `72ba53788bf23d75` (`mpv --version`: mpv v0.42.0, libplacebo v7.387.0, FFmpeg 9.0.2). Each run started mpv paused with `--no-config --idle=no --pause --keep-open=always --ao=null --msg-level=all=v --show-dependent-tracks=yes --input-ipc-server=…`. It waited until `video-frame-info` existed, read `track-list`, `video-params`, `video-out-params`, `video-target-params`, `vo-passes`, `hwdec-current` and `current-vo` over IPC, ran `screenshot-to-file <png> video`, and quit.

Display runs used a nested compositor that opens no window on the desktop:

```sh
scripts/bounded.sh dvkwin 2G -- kwin_wayland --virtual --no-lockscreen --socket dvfel-kwin --width 1920 --height 1080 &
unset DISPLAY; export WAYLAND_DISPLAY=dvfel-kwin
mpv --no-config --vulkan-device=help      # lavapipe UUID, as in apps/desktop/e2e/support/mpv.ts
scripts/bounded.sh dvprobe 3G -- python3 probe.py …   # each mpv run
```

`LVP` = `--vo=gpu-next --gpu-api=vulkan --gpu-context=waylandvk --vulkan-device=<lavapipe UUID>`. `NV` is the same with the NVIDIA device's UUID.

| Run           | File                     | Options                                                         | `enhancement layer` in `vo-passes/fresh/*/desc`                                                    | Screenshot md5 (first 8)           | Log                                              |
| ------------- | ------------------------ | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------ |
| null-sw       | p7 FEL mkv               | `--vo=null --hwdec=no`                                          | (property unavailable)                                                                             | `a65fb25e` (decoded BL, no render) | splitter line at `v`; two `hevc` decoders opened |
| lvp-on        | p7 FEL mkv               | `LVP --hwdec=no`                                                | **yes**                                                                                            | `b3c3bd00`                         | none at warn                                     |
| lvp-off       | p7 FEL mkv               | `LVP --hwdec=no --vf=format:enhancement-layer=no`               | no                                                                                                 | `cc7f621c`                         | none at warn                                     |
| lvp-autosafe  | p7 FEL mkv               | `LVP --hwdec=auto-safe` (picked `nvdec-copy`)                   | **yes**                                                                                            | `b3c3bd00`                         | none                                             |
| lvp-nvdeccopy | p7 FEL mkv               | `LVP --hwdec=nvdec-copy`                                        | **yes**                                                                                            | `b3c3bd00`                         | none                                             |
| lvp-gl        | p7 FEL mkv               | `--vo=gpu-next --gpu-api=opengl --hwdec=no` (llvmpipe EGL)      | **yes**                                                                                            | `c735a461`                         | none                                             |
| gpu-gl        | p7 FEL mkv               | `--vo=gpu --gpu-api=opengl --hwdec=no`                          | no                                                                                                 | `a9b2d07a`                         | **none: silent drop**                            |
| nv-sw         | p7 FEL mkv               | `NV --hwdec=no`                                                 | **yes**                                                                                            | `f0507859`                         | none                                             |
| nv-nvdec      | p7 FEL mkv               | `NV --hwdec=nvdec` (native CUDA interop, `hw-pixelformat p010`) | **yes**                                                                                            | `f0507859`                         | none                                             |
| nv-vulkan     | p7 FEL mkv               | `NV --hwdec=vulkan`                                             | **yes**                                                                                            | `f0507859`                         | none                                             |
| mp4-hvce      | p7 FEL mp4, single track | `LVP --hwdec=no`                                                | **yes**                                                                                            | `b3c3bd00`                         | none                                             |
| ts-dual       | p7 dual-track TS         | `LVP --hwdec=no`                                                | **yes** (EL track `dependent: true`, `[el_pair]` in the vf chain)                                  | flat picture                       | none                                             |
| mp4-dual      | p7 dual-track MP4        | `LVP --hwdec=no`                                                | **no**: EL track `dependent: false`, not paired; BL `colormatrix bt.2020-ncl`, no `reshaping` pass | flat picture                       | **none: silent drop**                            |
| mp4-p81       | p8.1                     | `LVP --hwdec=no`                                                | no (no EL)                                                                                         | flat picture                       | none                                             |
| mel           | MEL mkv                  | `LVP --hwdec=no`                                                | no (splitter and `[el_pair]` present)                                                              | `cc7f621c` = lvp-off               | none                                             |

The `vo-passes/fresh` list for lvp-on:

```
merging planes
ortho (vert) upscaling (lanczos)   ×4
ortho (horiz) upscaling (lanczos), color decoding, reshaping, ortho (horiz) upscaling (lanczos), ortho (horiz) upscaling (lanczos), ortho (horiz) upscaling (lanczos), enhancement layer
ortho (vert) downscaling (hermite)
ortho (horiz) downscaling (hermite), peak detection
spline tone map (2331 -> 319), gamut map (perceptual)
```

The list for lvp-off is the same without the three extra EL upscaling passes and without `, enhancement layer`. Its tone map reads `spline tone map (1994 -> 253)`. The EL changes the measured peak.

What the runs show:

- With the same renderer and device, the `enhancement layer` pass appears exactly when the screenshot changes (`b3c3bd00` against `cc7f621c` on lavapipe). Software decoding, `nvdec-copy`, native `nvdec` and `vulkan` hwdec give identical pixels on one device (`f0507859` on NVIDIA, `b3c3bd00` on lavapipe).
- MEL renders identically to FEL with the EL turned off. libplacebo's `nlq_active` gate behaves as the source says, and the MEL EL is still split, decoded and paired, then dropped as having nothing to add.
- A dual-track MP4 is not paired: FFmpeg's mov demuxer creates no Dolby Vision stream group for it. The RPU sits on the EL track, so the BL plays as plain HDR10 (`colormatrix bt.2020-ncl`). MKV and TS dual-track files are paired.

Not tested: VAAPI. This machine has no VA-API driver (`vainfo`: `va_openDriver() returns -1`), so the `vaapi` path, which harakiri's `auto-safe` picks on AMD and Intel, is unverified. The code path is the same as for `nvdec` (a second hwdec decoder, mapped by the VO's `el_hwdec` slot, `video/out/vo_gpu_next.c:1076-1105`). A failed mapping logs the `warn` line above. The dev/vm guest was not used either. It has KWin virtual and lavapipe, so the lavapipe runs should reproduce there.

## 4. What a headless run can and cannot be trusted for

- Trustworthy: the `vo-passes` descriptions, the split/pair log lines, `track-list` (with `--show-dependent-tracks=yes`), and `screenshot-to-file … video` on `vo=gpu-next`. Under KWin virtual all of these come from the real libplacebo render path. lavapipe is a conformant Vulkan driver, and the same pass list appears on a hardware GPU.
- Not trustworthy without a display: whether the composed picture is right (the screenshot is in the target colour space of an SDR virtual output: `video-target-params/gamma` is `gamma2.2`, then tone mapped), and anything about hardware-decoder mapping on the HTPC's GPU. A screenshot hash depends on the device and API (`b3c3bd00` lavapipe Vulkan, `c735a461` lavapipe GL, `f0507859` NVIDIA), so a test should compare EL on against EL off on one device, never a hash committed to the repo.
- `vo=null` is not enough: it has no `vo-passes`, and its screenshot is the decoded BL with no composition.

## Unknowns

- **Per-frame NLQ.** `nlq_active` is computed per RPU. A real FEL film could have frames whose NLQ is trivial, and those frames would show no `enhancement layer` pass. The FATE sample has one frame. Experiment: play a real FEL title (owner's library, opt-in) and sample `vo-passes` once a second for a minute. Count the samples without the pass.
- **`vo-passes` is "human-friendly" and its pass count "should not be relied upon"** (`DOCS/man/input.rst:3899-3931`). The `enhancement layer` string comes from libplacebo (`src/renderer.c:1723`) and could change in a later libplacebo. The FATE test below pins it for the bundled version.
- **MEL against a silent drop.** From mpv's outside, an MEL file and an FEL file whose EL libplacebo dropped look the same (EL split and paired, no pass). mpv exposes no `el_type`. Under `vo=gpu-next` with no `dolbyvision=no` filter, the only silent libplacebo drop is `nlq_active == false` (`src/renderer.c:3652-3667`), and that means "nothing to compose". Every other failure logs at `warn` or `error`.
- **VAAPI** (see above). Experiment: on an AMD or Intel machine, run the lvp-on probe with `--hwdec=vaapi` and the GPU's Vulkan device.

## What Phase 9 should do

**Observation to read.** Sample `vo-passes` over IPC (it is a node: `{fresh: [{desc, last, avg, peak, count, samples}], redraw: […]}`).

- Applied: some `fresh[i].desc` contains the substring `enhancement layer`.
- Not applied: no `fresh` desc contains it while a frame is on screen (`fresh` is non-empty).
- Read it once after the first frame, then on the watcher's interval. Treat "absent in every sample of a window" as not applied, the same way the audio checks use a window. This also covers per-frame trivial NLQ.

Combine it with two facts that tell "there is an EL to apply" apart from "nothing to apply":

- Start mpv with `--show-dependent-tracks=yes`. Then `track-list` has a video entry with `dependent: true` and `dolby-vision-profile: 7` when mpv split or paired an EL. A profile 7 BL with no dependent sibling (the dual-track MP4 case) means mpv found no EL to pair. Check that the option does not change harakiri's own track menus: they must filter out `dependent: true` entries.
- Keep Jellyfin's `DOVIWithEL` only as the expectation that an EL exists, not as the label.

**mpv options harakiri must add.** None to turn FEL on: it is on by default. Add `show-dependent-tracks=yes` (for the observation above) to `buildPlaybackArgs`, and never add `vf=format:enhancement-layer=no` or `dolbyvision=no`. `request_log_messages` stays at `warn`. The split and pair lines are `v`, so do not rely on them.

**What counts as a reported downgrade ("enhancement layer dropped").** The source is DV profile 7 with an EL (Jellyfin says `DOVIWithEL`, or `track-list` has the dependent EL track), and any of these holds:

1. The renderer is `opengl-legacy` (`vo=gpu`). It never composes the EL and logs nothing, so the engine should know this without an observation: stepping down to `opengl-legacy` on a DV 7 FEL source also drops the EL.
2. mpv logs one of the `warn` lines: "'dovi_split' BSF not available" (prefix `mkv` or `lavf`), "Failed to set up enhancement-layer decoder", "Failed to set up enhancement-layer pairing", or "Failed setting up enhancement layer; rendering base layer only." (`vo/gpu-next`). Today `playback.ts:793-801` passes on only `ao` warnings and non-warn `vo` messages, so these need their own route. libplacebo's "Failed sampling enhancement layer" is an `error` under `vo/gpu-next/libplacebo`. Today it would count as a renderer error and step the renderer down, which is wrong for an EL-only failure; match its text before the generic `vo` rule.
3. The source has an EL, but `track-list` has no dependent EL track (an unpaired dual-track MP4).
4. On `gpu-next`, the dependent EL track exists, no warning was logged, and `vo-passes` never shows `enhancement layer` across the window. Per the libplacebo source this means the RPU's NLQ is trivial, so the file behaves as MEL. Report it as "MEL: no enhancement to apply", not as a downgrade. Keep the FEL label off.

**FATE-tier test (`apps/desktop/src/main/player/dovi-fel.fate.test.ts`, or `packages/mpv`).**

- Inputs: `HARAKIRI_FATE_DIR/dovi-p7-hvce.mkv` (already pinned as `fate-dv-p7-fel`). Throw naming `mise run media:fetch-fate` if it is missing, as `hbr.fate.test.ts` does.
- Display: start `kwin_wayland --virtual --no-lockscreen --socket <unique>` through `scripts/bounded.sh` (the same as `apps/desktop/e2e/headless.sh:10-19`). Throw naming the doctor check if `kwin_wayland` is missing. Run the bundled mpv with `WAYLAND_DISPLAY=<socket>`, no `DISPLAY`, `--vo=gpu-next --gpu-api=vulkan --gpu-context=waylandvk --vulkan-device=<lavapipeDeviceUuid()> --hwdec=no --ao=null --pause --keep-open=always --show-dependent-tracks=yes`.
- Assertions, with literal values:
  - `track-list` has a video track with `title: "Dolby Vision enhancement layer"`, `dependent: true`, `dolby-vision-profile: 7`, `demux-w: 1920`.
  - `video-params/colormatrix` is `"dolbyvision"`.
  - Some `vo-passes.fresh[].desc` contains `"enhancement layer"`.
  - A second run with `--vf=format:enhancement-layer=no` has no such pass, and its `screenshot-to-file … video` PNG differs from the first run's. Compare the two runs; commit no hash.
  - A third run with `--vo=gpu --gpu-api=opengl` has no such pass. This pins the `opengl-legacy` downgrade.
- Optional, if an MEL case is wanted in CI: generate the MEL variant at test time from the FATE file with `dovi_tool -m 1 convert` (dovi_tool is pinned in `mise.toml`) and the RPU swap described in section 2, then assert no pass and a screenshot equal to the EL-off run's. Nothing derived from the FATE file is committed.
- Cost: each run is one 4K frame on lavapipe, under 2 s here. Cap each mpv at 3G with `scripts/bounded.sh`.
