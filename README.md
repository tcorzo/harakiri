<div align="center">

<p><img src="docs/assets/readme/icon.svg" alt="" width="104"></p>

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme/logo-light.svg">
  <img src="docs/assets/readme/logo.svg" alt="harakiri" width="300">
</picture></p>

**A TV-first, gamepad-first Jellyfin player that just works.**

[![Platform: Bazzite · Steam Game Mode · KDE Wayland](https://img.shields.io/badge/platform-Bazzite%20%C2%B7%20Steam%20Game%20Mode%20%C2%B7%20KDE%20Wayland-1a1312?style=flat-square&labelColor=0a0605)](#steam-game-mode)
[![Jellyfin 10.11 · 12.4](https://img.shields.io/badge/jellyfin-10.11%20%C2%B7%2012.4-1a1312?style=flat-square&labelColor=0a0605)](https://jellyfin.org)
[![mpv 0.42 · gpu-next · Vulkan](https://img.shields.io/badge/mpv-0.42%20%C2%B7%20gpu--next%20%C2%B7%20Vulkan-1a1312?style=flat-square&labelColor=0a0605)](https://mpv.io)
[![Status: alpha](https://img.shields.io/badge/status-alpha-9b0f1b?style=flat-square&labelColor=0a0605)](#install-the-appimage)

[Why](#why-another-jellyfin-client) • [Showcase](#showcase) • [Getting started](#getting-started) • [Proving fidelity](#how-harakiri-proves-fidelity) • [Layout](#project-layout)

<img src="docs/assets/readme/library.png" alt="The harakiri library screen: Harakiri (1962) on stage, full-bleed, with its programme notes and Play focused" width="100%">

</div>

## Why another Jellyfin client?

Basically, I got fed up with not being able to just sit down with a meal and _watch a movie_. Every single time I had to mess around with settings, audio passthrough, tone-mapping, transcoding, etc. BROTHER, give me my movieeeee. So I built harakiri to just work. It attempts to play whatever you throw at it at the highest possible quality, but, if it can't it won't just blow up. It gracefully and unobtrusively falls back to a lower quality (see the [compatibility table](docs/fidelity/compatibility.md)).

## Showcase

<table>
  <tr>
    <td width="50%"><img src="docs/assets/readme/title.png" alt="The Harakiri film page with programme notes, synopsis, cast and Play"></td>
    <td width="50%"><img src="docs/assets/readme/rows.png" alt="Programme rows of posters from the library, one focused"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/readme/screening.png" alt="The screening handoff: the house dims and a slug states the signal path"></td>
    <td width="50%"><img src="docs/assets/readme/player.png" alt="Harakiri playing in mpv with harakiri's controls drawn over it"></td>
  </tr>
</table>

## Getting started

### Install the AppImage

> [!WARNING]
> harakiri is an early alpha, built for one living-room setup: Bazzite in Steam Game Mode, an HDR TV and an AV receiver. Expect rough edges and breaking changes. Until 1.0, a feature moves the version by a patch (0.1.0 → 0.1.1) and a breaking change by a minor (0.1.x → 0.2.0).

Each [GitHub release](https://github.com/tcorzo/harakiri/releases) ships one Linux x64 AppImage, and it is all you install. It carries harakiri's own mpv build, with its FFmpeg and libraries, so it needs no system mpv or ffmpeg. It is built and checked for Bazzite (Fedora 44 or newer), and needs glibc 2.43 or newer and the host's `libssl.so.3`.

```sh
chmod +x harakiri-x86_64.AppImage
./harakiri-x86_64.AppImage
```

### Steam Game Mode

Steam Game Mode on Bazzite is harakiri's main target. KDE Plasma on Wayland works too. These steps take a fresh install to a film on the couch.

1. In Desktop Mode, download `harakiri-x86_64.AppImage` from the latest release and make it executable, as above. Keep it where it will stay, say `~/Applications`, before you add it to Steam. The shortcut runs a script that names the AppImage's path. If you move the AppImage, start it once from its new place, and it points the script there.
2. Open Steam, then start harakiri and sign in to your server. harakiri has to be signed in to offer the next step.
3. Choose "Add to Steam". The library offers it once, on a card headed "Play harakiri from Steam", and Settings offers it until harakiri is added. It adds a shortcut and writes harakiri's artwork for it. The art may show only after Steam restarts. The shortcut runs a small launcher script that clears Steam's overlay `LD_PRELOAD`, which would crash the UI's GPU process. If Steam does not list harakiri in time, harakiri says so: open Steam and try again.
4. Switch to Game Mode and start harakiri from your Steam library.
5. Sign in once more, with the gamepad. Game Mode has no keyring, so it cannot open the sign-in that Desktop Mode sealed in the desktop's keyring. This time harakiri keeps the sign-in in a file only your user can read, and Settings says "Signed in on this device without a keyring". From then on, both Game Mode and Desktop Mode open on the library.
6. For HDR at the TV, turn on HDR in Steam's display settings. With it off, expect the player to say "The display takes SDR only" and tone-map HDR films to SDR. That is not verified in Game Mode yet.

harakiri updates itself. It downloads a new release while nothing plays, and Settings offers "Restart to update". At each start it points the launcher script at the current AppImage, so the Steam shortcut keeps working. That is not verified in Game Mode yet.

Two more steps may help. Neither is verified yet.

- If a 4K film shows "Scaled down to 1920×1080 by the output", Steam is giving harakiri a 1080p display. Try harakiri's Properties in Steam → Game Resolution: Native.
- If the TV stays at 60 Hz, 24p films judder. 120 Hz divides evenly by 24. Try putting `CUSTOM_REFRESH_RATES=60,120` in `~/.config/environment.d/10-gamescope-session.conf` and restarting Game Mode. Then, in Quick Access → Performance for harakiri, set Refresh Rate to 120 and turn Frame Limit off. Check the TV's own signal info, not Steam's label.

### Build from source

This is the developer setup. To play films, install the AppImage: it needs none of the tools below.

You need [mise](https://mise.jdx.dev), which pins bun, node, hk and the HDR tools, and these Fedora packages outside mise:

- `ffmpeg` from RPM Fusion, for the test harness.
- `weston` 15 or newer, `kwin` and `mesa-vulkan-drivers`, for the headless harness.
- `podman`, for the dev and test Jellyfin and the mpv build.
- The libraries Playwright's Chromium links, for the browser tests: `nss`, `atk`, `at-spi2-atk`, `alsa-lib`, `cups-libs`, `pango`, `libXcomposite`, `libXdamage`, `libXrandr`, `mesa-libgbm`, `libxkbcommon`. A Fedora desktop has them all.
- A read-write `/dev/kvm` (join the `kvm` group), for the microVM guest that runs e2e and the platform tests. Its first run downloads smolvm, a Fedora image and about 2 GB of packages into `.cache/vm`.

`setup` ends with `mise run doctor`, which checks the harness tools above, so it needs them installed. `setup` also builds harakiri's mpv in podman. The first build takes minutes and pulls about 2 GB of images; the bundle it leaves in `.cache/mpv` is about 67 MB.

```sh
mise trust && mise run setup   # deps, Chromium for the browser tests, git hooks, harakiri's mpv, and a check of the media stack
mise run dev                   # the app with hot reload
mise run package               # the same AppImage a release ships, into apps/desktop/dist
```

### Everyday commands

| Command                 | What it does                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `mise run check`        | Everything CI gates on: lints, types, unit, browser and harness tests. No server, no network.                              |
| `mise run test:browser` | Only the renderer's component tests that need a real layout, in headless Chromium.                                         |
| `mise run e2e`          | Builds the app and drives it with Playwright inside a nested, invisible KWin, mostly in the dev/vm guest.                  |
| `mise run doctor`       | Checks the harness tools: ffmpeg, the headless compositors, podman, dovi_tool, hdr10plus_tool and a read-write `/dev/kvm`. |
| `mise run test:fate`    | Proves DTS-HD MA, DTS:X and TrueHD Atmos passthrough on FFmpeg's FATE samples.                                             |
| `mise run htpc:check`   | On the HTPC only (`HARAKIRI_HTPC=1`), over SSH: walks you through the checks that need the TV, the receiver and Steam.     |
| `mise tasks`            | Lists the rest.                                                                                                            |

### Check on the HTPC

`mise run htpc:check` is the owner's checklist for what only the TV, the receiver and Steam can show. It reads the AppImage's run log as evidence. It needs no `mise run setup`: that is the developer setup, and its `doctor` wants the harness tools.

1. On the HTPC, in Desktop Mode, turn on SSH once: `sudo systemctl enable --now sshd`.
2. Clone the repo there, run `mise trust && mise install`, and put `HARAKIRI_HTPC=1` in `.env`.
3. From a phone or a laptop, SSH in and run `mise run htpc:check` in the clone. It installs the dependencies (`bun install --frozen-lockfile`) first. Run it over SSH: switching to Game Mode ends the desktop session, and any terminal in it.

The items follow the Steam Game Mode steps above, from a fresh install in Desktop Mode through one switch to Game Mode. The check rewrites its result, `.cache/htpc/<start time>.md`, after each answer, so a dropped session keeps what was answered. A rerun starts over, in a new file. The `update` item needs a second run after the next release: on the first, answer no; on the rerun, start the AppImage the first run checked and let it update.

> [!TIP]
> Heavy processes run in their own memory-capped systemd scope through [`scripts/bounded.sh`](scripts/bounded.sh), and `mise run watchdog` stops the largest one before the machine runs out of memory. The `mise` tasks already do this.

## How harakiri proves fidelity

No automated tier of the harness needs an HDR TV or an AV receiver. On top of them, `mise run htpc:check` is the owner's checklist on the HTPC itself.

| Area     | What is checked                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sound    | The IEC 61937 stream from `ffmpeg -f spdif` and from `mpv --ao=pcm` is extracted by a hand-rolled parser and compared byte for byte with the source track.                    |
| Picture  | mpv runs headless under `kwin_wayland --virtual` with lavapipe, and its properties prove the Dolby Vision profile, the reshaping pass and the target colorspace.              |
| HDR      | Weston 15 headless stands in for an HDR TV, and the Wayland protocol log shows mpv setting PQ, BT.2020 and the HDR metadata.                                                  |
| Jellyfin | A real Jellyfin 12.4 and 10.11 in podman return direct play with no transcoding URL for every fixture. Jellyfin Desktop's own profile, run as a negative control, transcodes. |
| Screens  | Renderer components render in headless Chromium with the real stylesheet, and the d-pad is pressed through the input hub: focus lands where the layout puts it.               |
| App      | Playwright drives the built Electron app through onboarding, d-pad and gamepad navigation, the play handoff, and resume, asserting mpv's real state over IPC.                 |

## Project layout

| Path                                     | What lives there                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`apps/desktop`](apps/desktop)           | Electron main process, preload, and the React renderer.                                      |
| [`packages/fidelity`](packages/fidelity) | The pure engine that decides how each play reaches the output and how it steps down.         |
| [`packages/mpv`](packages/mpv)           | A typed JSON IPC client for mpv and the playback argument builder.                           |
| [`packages/jellyfin`](packages/jellyfin) | The client generated from the pinned OpenAPI spec, and the "never transcode" device profile. |
| [`packages/input`](packages/input)       | One action model for keyboard, gamepad and remote, and the guard between the UI and mpv.     |
| [`packages/harness`](packages/harness)   | The IEC 61937 extractor, picture checks, the `doctor` CLI, and the generated media corpus.   |
| [`dev/jellyfin`](dev/jellyfin)           | The local dev Jellyfin: podman, a pinned image, an idempotent bootstrap.                     |
| [`dev/vm`](dev/vm)                       | The microVM guest (smolvm, Fedora) that runs e2e and the platform tests off your desktop.    |

## Further reading

- [`docs/PRD.md`](docs/PRD.md): scope, behaviour, fidelity rules and acceptance criteria. It is the source of truth.
- [`docs/fidelity/compatibility.md`](docs/fidelity/compatibility.md): what plays on which output, and why each downgrade happens.
- [`docs/research/`](docs/research): the research behind every choice, including a census of a real 1,600-file library.
- [`CLAUDE.md`](CLAUDE.md): how to work in the repo, the rules, and what enforces each one.

## License

harakiri is MIT. See [LICENSE](LICENSE).

The AppImage also carries mpv, FFmpeg and the libraries they load, in `resources/mpv/`. mpv is a separate program that harakiri starts and talks to over IPC, and that bundle is conveyed under the GPL, version 3. Its license files are in `resources/mpv/licenses/`, and its complete source (the recipe, every source tarball and every Fedora source RPM it was built from) is `harakiri-mpv-source.tar` on each release.
