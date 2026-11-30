---
version: 1
slug: "src-renderer"
primary_target: "src/renderer"
related_targets: []
---

# Library and playback handoff (harakiri desktop)

Scope: the whole renderer world, first proven on the stage (the top line, Home, Movies, Shows, Search, and the film and series pages) and the play handoff. Onboarding, Settings and the mpv-drawn player controls inherit it. Visitor mode: Experience for the stage; Operate for onboarding, Settings and player controls.
Audience and job: one owner on the couch, gamepad in hand, lamps down, choosing a film or an episode from their own collection in as few presses as possible and trusting what reaches the TV and receiver.
Constraints: d-pad plus select, back and menu only; ten-foot legibility; overscan-safe; reduced motion respected; no busy or gamer-like devices; fidelity never reads as a codec spec sheet; a screen prints what helps choose and start, and never repeats a fact it already shows.
Memorable moment: the screening handoff into mpv.

## Direction contract

THESIS: The library is a festival programme for one. Every title is a programme entry whose technical facts read as screening notes. It refuses the streaming-service template of identical card rows under a logo-red chrome: its red is a programme's printed section colour and the fill of the one action that starts a film, never a frame around the catalogue.

OWN-WORLD: The film's own backdrop is the ground, dimmed under a deep programme-ink field that owns the lower part of the frame, and a measured ink wash under the top line. A title is its logo; its name is set in type only where the library has no logo. On the stage one family, `--font-stage` (Geist for now), set at one width and one register lighter than the brand's fine brush crane, ranks type by size, weight and tone; the facts under a title are one quiet note line with each format's own logo. Off the stage one condensed-to-wide grotesk family, Archivo, is set like a catalogue. Section tabs and Play share one committed festival colour, Harakiri Red (a dark arterial red on a warm near-black ink), the only accent; Play is the only red block that carries a line of type. Problems carry an amber mark, never red. Marks are Phosphor's regular outline. Focus on the stage is the TV's own: Lift grows a poster, a still or Play over a soft dark shadow, and Dock gives everything set in type a paper highlight that slides inside its group or a paper fill where it stands alone, with one 24px corner. Never a ring, never colour alone.

STORY: The owner sees one film presented as tonight's screening, understands its programme notes at a glance (year, runtime, picture, sound), and either presses play or moves down to Continue Watching, Recently Added, Shows and Movies. The top line leads to the Movies and Shows grids with their A to Z rail and to Search, which finds titles, episodes and people as the owner types. A title page offers Play, or Resume, first; a series page adds the season select and the season's episodes at Next up. Back always returns to the card the owner came from.

FIRST VIEWPORT: Full-bleed backdrop of the featured film under the top line (the crane as Home, Movies, the search mark and Shows centred, the cog for Settings), its logo centred low, the note line beneath, Play focused with Details beside it, and the carousel's segment bar under them. The rest of the library waits out of sight below, signalled only by a small drifting caret at the bottom edge. The carousel advances through 5 featured films, HDR first, holding each for 8 seconds, and stops under reduced motion; focus re-lights the whole field.

FORM: Film festival programme catalogue, candidate 3 of 7 on the ordered list, seed key 1ac23202. Signature interaction: the screening handoff. The house dims, a programme slug states the signal path ("Dolby Vision mapped to HDR10 · TrueHD Atmos bitstream"), then mpv takes the screen.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Festival colour and accent: resolved by the owner on 2026-11-17 as one Harakiri Red for bands and Play (DESIGN.md, Colors).
- Type family: Archivo Variable off the stage, chosen at build. On the stage the owner has not settled the typeface; Geist stands in, and a change is one edit to `--font-stage` and its `@font-face`.
- How the mpv-drawn controls translate the world in ASS.
