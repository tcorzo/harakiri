---
name: harakiri
description: A TV-first, gamepad-first Jellyfin player whose library reads like a printed screening programme.
colors:
  ink: "oklch(0.13 0.008 40)"
  ink-raised: "oklch(0.18 0.011 40)"
  ink-line: "oklch(0.34 0.012 40)"
  house: "oklch(0.06 0.006 40)"
  shade: "oklch(0.06 0.007 40 / 0.6)"
  paper: "oklch(0.955 0.01 85)"
  paper-dim: "oklch(0.8 0.016 70)"
  paper-faint: "oklch(0.66 0.02 65)"
  band: "oklch(0.44 0.17 25)"
  play: "oklch(0.44 0.17 25)"
  play-ink: "oklch(0.955 0.01 85)"
  alert: "oklch(0.84 0.15 85)"
typography:
  marquee:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "5.5rem"
    fontWeight: 820
    lineHeight: 0.94
    fontVariation: "'wdth' 125"
  title:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "4rem"
    fontWeight: 800
    lineHeight: 0.98
    fontVariation: "'wdth' 125"
  heading:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 780
    lineHeight: 1.1
    fontVariation: "'wdth' 118"
  notes:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 540
    lineHeight: 1.25
    fontFeature: "'tnum' 1"
    fontVariation: "'wdth' 72"
  body:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 420
    lineHeight: 1.45
    fontFeature: "'tnum' 1"
    fontVariation: "'wdth' 100"
  caption:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.3
    fontFeature: "'tnum' 1"
    fontVariation: "'wdth' 72"
  label:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 620
    lineHeight: 1.3
    letterSpacing: "0.1em"
    fontVariation: "'wdth' 72"
  stage-display:
    fontFamily: "Geist, sans-serif"
    fontWeight: 640
    letterSpacing: "-0.035em"
  stage-nav:
    fontFamily: "Geist, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 560
    lineHeight: 1
    letterSpacing: "-0.015em"
  stage-head:
    fontFamily: "Geist, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.45
    letterSpacing: "-0.015em"
  stage-play:
    fontFamily: "Geist, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    letterSpacing: "-0.015em"
  stage-notes:
    fontFamily: "Geist, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.3
rounded:
  none: "0"
  stage: "1.5rem"
spacing:
  safe-x: "5vw"
  safe-y: "5vh"
  margin: "7.5rem"
  gutter: "2.5rem"
  row-gap: "2rem"
components:
  button-play:
    backgroundColor: "{colors.play}"
    textColor: "{colors.play-ink}"
    typography: "{typography.heading}"
    rounded: "{rounded.none}"
    padding: "0 2rem"
    height: "4.5rem"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 1.75rem"
    height: "4.5rem"
  button-quiet-focus:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  list-action:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    typography: "{typography.heading}"
    rounded: "{rounded.none}"
    padding: "1rem"
    height: "4.5rem"
  list-action-focus:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  section-band:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0"
  margin-band:
    backgroundColor: "{colors.band}"
    textColor: "{colors.paper}"
    width: "3.5rem"
    height: "10rem"
  poster-card:
    backgroundColor: "{colors.ink-raised}"
    rounded: "{rounded.none}"
    width: "13.5rem"
  still-card:
    backgroundColor: "{colors.ink-raised}"
    rounded: "{rounded.none}"
    width: "24rem"
  side-sheet:
    backgroundColor: "{colors.ink-raised}"
    width: "46rem"
  stage-play:
    backgroundColor: "{colors.play}"
    textColor: "{colors.play-ink}"
    typography: "{typography.stage-play}"
    rounded: "{rounded.stage}"
    padding: "0 2rem"
    height: "4.5rem"
  stage-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.paper-dim}"
    typography: "{typography.body}"
    rounded: "{rounded.stage}"
    padding: "0 1.25rem"
    height: "4.5rem"
  stage-quiet-focus:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  stage-poster:
    backgroundColor: "{colors.ink-raised}"
    rounded: "{rounded.stage}"
    width: "13.5rem"
  stage-still:
    backgroundColor: "{colors.ink-raised}"
    rounded: "{rounded.stage}"
    width: "24rem"
  episode-still:
    backgroundColor: "{colors.ink-raised}"
    rounded: "{rounded.stage}"
    width: "18rem"
  stage-sheet:
    backgroundColor: "{colors.ink-raised}"
    width: "40rem"
---

# Design System: harakiri

## Overview

**Creative North Star: "The Screening Programme"**

Every screen is set like a page of a printed programme seen from the couch. The owner's own artwork is the ground: backdrops run full bleed and a deep warm near-black ink field rises over the frame to carry the type. Nothing floats on a card, and one red does all the colour work: it marks the section you are in and it fills the action that starts the film. Play is the only red block that carries a line of type.

The product has two registers. The stage is the library: the top line, Home, Movies, Shows, Search and the title pages. It sets every word in one family at one width, `--font-stage`, and ranks type by size, weight and tone. A title is its logo, and the facts under it are one quiet note line. Settings, onboarding and the screening handoff keep the first register: one variable grotesk, Archivo, that changes width, so titles go wide and heavy and technical notes go condensed with tabular figures.

The system is built for ten feet and a d-pad. The root size tracks the screen height (1rem is 100vh / 67.5, so 16px at 1080p and 32px at 4K), every layout sits inside a 5% overscan-safe frame, and every focusable thing shows focus by two cues at once. Motion is slow and theatrical (long eased re-lights, a dimming house before playback) and disappears entirely under reduced motion.

Density is low and deliberate. A screen prints what helps choose and start a title. It carries one title, one line of notes, a few actions, and on Home's first view nothing else but a small arrow to the rows below. Technical facts carry their real signal state and sit low in the hierarchy: the film is the content.

**Key Characteristics:**

- Artwork as the ground, a warm near-black ink field as the reading surface.
- On the stage, one family at one width in `--font-stage` (Geist for now). Elsewhere, one variable family with hierarchy carried by width (62 to 125 axis) as much as weight.
- Square geometry off the stage. On the stage, pictures, Play and the focus shapes take one corner of 24px (`--sh: 1.5rem`). Hairline rules instead of containers.
- One accent, Harakiri Red, a dark arterial red: it fills Play and Resume and marks sections with short tabs. Play is the only red block that carries horizontal type.
- Problems carry a small Torch Amber square and words, never red, so an error is never read as the brand.
- Focus on the stage is Lift for posters, stills and Play (a growth over a soft dark shadow) and Dock for everything set in type (a paper highlight that slides inside its group, or a paper fill for an item that stands alone). Off the stage it is a paper outline plus scale, or a full paper inversion. Never a ring on the stage, and never colour alone.

## Colors

A warm near-black night palette with warm paper type and one dark arterial red that does all the colour work: it marks structure and it starts the film. Everything else is paper on ink. The ink family shares one warm hue (40), and the dim papers lean the same way, so nothing on screen reads cold.

### Primary

- **Harakiri Red** (band): the one accent, a dark arterial red. The section tab on Settings and onboarding, the fine tab before each row and sheet head, the Welcome screen's full-height band, the 2px underline of the season showing in the season sheet, and text selection. Paper on it holds 7.4:1, and it stands 2.4:1 off the ink. It is the only saturated surface in the product.
- **Play Red** (play): Harakiri Red under the name the Play button reads. The token is defined as the band's red, so the two can never drift. It fills Play and Resume, and the player's state tile in the mpv overlay, Play in miniature with a paper glyph and an ink keyline. Play is the only red block that carries a line of type, so the eye finds it from across the room.
- **Play Paper** (play-ink): the paper type and glyph set on Play Red; the token is Paper.

### Tertiary

- **Torch Amber** (alert): a solid square the height of a capital, set before a problem sentence (unreachable server, wrong password, a failed start, a server that must transcode, a downgrade in the player), like an usher's torch in a dark house. Always paired with words; never a fill or a text colour. It sits 60 degrees of hue and 0.4 of lightness away from Harakiri Red, so a problem never reads as the brand. It is nearly the retired Saffron Play (oklch(0.85 0.16 80)); it comes back only as this mark, never as a fill.

### Neutral

- **Programme Ink** (ink): the page. Body background, the ink field over artwork, and focused text on paper inversions.
- **Raised Ink** (ink-raised): image placeholders before artwork loads, on-screen keyboard keys, and the side sheet for track choice.
- **Ink Rule** (ink-line): the unfilled part of progress rules off the stage and of the handoff station bars.
- **House Dark** (house): the near-black ground of the screening handoff, darker than the page, as the lights go down. At this lightness sRGB holds it at #010100: the warm hue is a hair off black, no more, which is the point.
- **Shade** (shade): a translucent dark used only inside soft shadows, under logos and behind the side sheet.
- **Paper** (paper): primary type, the focus outline off the stage, the filled part of progress, the Dock's highlight and fill on the stage, and the background of focused quiet and list actions.
- **Dock Panel**: Paper mixed 10% into Ink, at 88% over the picture. The panel under the top line's destinations and under the on-screen keyboard.
- **Dock Here**: Paper at 15%. The fill that marks the destination you are in on the top line.
- **Dim Paper** (paper-dim): secondary type: notes labels, overviews, server names, signal-state words.
- **Faint Paper** (paper-faint): the curtain wordmark, hint lines, and the input underline at rest.
- **Hairline**: Paper mixed to 22% over transparent, used for every rule and frame (row rules, quiet action frames, list dividers).

### Named Rules

**The One Red Rule.** Harakiri Red is the only saturated surface in the product; Torch Amber appears only as a small problem mark. The red has two jobs. It names where you are: the section tab on Settings and onboarding, the fine tab before each row and sheet head, the Welcome band, the underline of the season showing, and text selection. The top line names where you are in paper, not red. It starts the film: the Play and Resume fill, and the player's state tile, Play in miniature. No other control, note, focus state, fact or illustration may use it.

**The Red Names Or Starts Rule.** Only Play and Resume are red blocks that carry a line of type, so a red block with words on it always starts the film. Section names sit in paper on ink beside a red tab, or run upward in the margin's tab. Tabs, bands and the season underline are never focusable, and the underline says which season is showing, not where focus is. The player's state tile shows whether the film that started is playing or paused; it is not a control. Focus on red is the paper ring and scale off the stage and the Lift on it, never a change of red.

**The Problem Is Never Red Rule.** Every problem leads with the Torch Amber square, the height of a capital, and states itself in plain words at weight 560. That covers a section that did not load, a wrong password, an unreachable server, a failed start, a server transcode, and a downgrade in the player. Red stays the brand's, so a band never reads as an alarm and an alarm never reads as a band.

**The Paper On Ink Rule.** Type is paper on ink at three strengths (paper, dim, faint). Hue is never used to rank text.

## Typography

**Stage Font:** `--font-stage`, Geist for now (self-hosted, OFL 1.1, with sans-serif)
**Display Font:** Archivo Variable, self-hosted (with Archivo, sans-serif), off the stage
**Body Font:** Archivo Variable, off the stage
**Label Font:** Archivo Variable, condensed, off the stage

**Character:** On the stage, one family at one width, ranked by size, weight and tone. Off the stage, one grotesk family stretched across its full width axis, as a programme catalogue sets titles wide and notes narrow. Figures are tabular everywhere so years, runtimes and minutes line up.

### The stage

The stage sets every word in `--font-stage`, one custom property in `ui/stage-type.css`, at width 100%. The owner has not settled the typeface. Geist stands in until then, and a change of family is one edit to `--font-stage` and its `@font-face`. The type sits one register lighter than the rest of the product, so it does not shout over the crane's fine brush line.

| Role                                              | Rest                                 | Focused                  |
| ------------------------------------------------- | ------------------------------------ | ------------------------ |
| A title in type (`.stage-display`)                | 640, tracking -0.035em               | not focusable            |
| A destination (`.stage-nav-word`)                 | 560, 1.625rem, tracking -0.015em     | 560: its neighbours hold |
| A section head, the season select (`.stage-head`) | 600, 1.5rem, tracking -0.015em       | 600                      |
| Play and Resume                                   | 600, tracking -0.015em; the code 480 | 600                      |
| A quiet action                                    | 500, body size, Dim Paper            | 600                      |
| A season line, a name in search                   | 540, 560                             | 650                      |
| The note line, captions                           | 500, 1.5rem                          | not focusable            |
| An A to Z letter                                  | 540, the current letter 660          | 680                      |
| A keyboard key, a wide key                        | 520, 600                             | 620, 700                 |
| The search field                                  | 480                                  | 480                      |

- Ten feet: nothing body-size goes below 480.
- Focus raises the weight one step, never above 700. The fill or the growth is the cue, and the weight only settles the type.
- Play is the one filled red block on screen, so it is still the first thing read.

### Hierarchy

The roles below are the type off the stage: Settings, onboarding and the screening handoff.

- **Marquee** (820, 5.5rem, 0.94, width 125%): empty-state headlines, the title on the handoff screen.
- **Title** (800 to 820, 4rem, 0.98, width 125%): page titles. The same size at 460 condensed sets the handoff signal slug.
- **Heading** (700 to 820, 2.25rem, 1.1, width 118 to 125%): the wordmark, Play, list choices, handoff sub-lines.
- **Notes** (540, 1.625rem, 1.25, width 72%): list details and the handoff's programme lines.
- **Body** (420 default, 560 to 680 on card names and problem sentences, 1.5rem, 1.45): overviews (max 60ch), quiet actions, the series name on episode cards at width 86%, section heads (760, width 118%).
- **Caption** (560 to 620, 1.5rem, 1.3, width 72%): episode codes and minutes left under episode cards, title counts.
- **Label** (620, 1.5rem or 1.375rem, letter-spacing 0.06 to 0.12em, uppercase, width 72 to 86%): the word beside a signal-state mark, handoff station names, credit terms ("Directed", "With"), and field labels. A label always names the value beside or below it.

### Named Rules

**The Width Carries Rank Rule.** Off the stage, wide means a name and condensed means a fact. Titles and section names set wide (118 to 125%); notes, numbers and captions set condensed (72%); running copy sits at 86 to 100%.

**The Tabular Rule.** Figures are tabular across the whole product, set on the body. Do not switch to proportional figures for display.

## Layout

The root size is 100vh / 67.5, so every rem scales with the screen height and a 4K TV gets exactly double the 1080p layout. All content sits inside an overscan-safe frame of 5vw horizontally and 5vh vertically; only artwork and the ink field run to the edge.

The stage has no margin column. Its top line runs across the top of every library screen inside the safe frame: the crane at the left is Home, Movies, the search mark and Shows sit centred on one Dock Panel, and the cog at the right is Settings. The destination you are in reads in full Paper on the Dock Here fill, and the others read in Dim Paper. The top line stands on a measured ink wash (see Elevation & Depth); no box or pill sits behind it.

Home's carousel stands on one centred axis while it holds the stage: its film logo up to 17rem tall and 43% of the screen width (a text title at 7.15rem), the notes centred under it, then Play and Details at their reduced size (3.6rem tall), so the title leads and the actions follow. Everywhere else content sits on the left safe edge, and the film logo is capped at a third of the screen width: 13rem tall on the film page, 8rem on Home over its rows and on the series page, and 5.5rem over a grid or in Search, where the title follows focus. Settings and onboarding keep a left margin column (7.5rem) with a 3.5rem Harakiri Red section tab, the section name set rotated and reading upward; the tab is as tall as its name and at least 10rem, and only Welcome runs the band the full height of the screen.

Home is the carousel plus programme rows. On arrival the carousel holds the whole screen: the rows wait out of sight below, and a single thin arrow centred at the bottom edge, half the safe margin above it, drifting slowly, says there is more. The carousel's block rests low, its film bar just under the actions. When focus moves into the rows the block lifts, the ink field deepens, and the rows slide vertically one row at a time over 700ms. In the rows the block is left-aligned and compact: the focused card's logo, notes and two-line overview. The rows move under a fixed horizon just above the focused row, feathered over 3rem, and nothing in them paints above it: a passed row fades out in 150ms as it slides under, so even a quickly tapped or held d-pad never draws a row across the banner, and a row coming back down rises from behind the horizon and fades in over 500ms. Rows waiting below dim their pictures to half opacity while their type keeps full contrast. Cards in a row are spaced 2rem apart. A row keeps 1.5rem of lead at each end and 1.5rem above its cards, and room below them for the shadow, so a lifted card never clips and never reaches a neighbour. Continue Watching sets stills on a 26rem pitch in a 19.5rem row; Recently Added, Shows and Movies set posters on a 15.5rem pitch in a 21rem row.

Movies and Shows are grids that follow the same horizon line by line. The focused title's logo, notes and two-line overview stand at the top left, and the grid sits under them, seven posters to a line, 2rem apart, with lines 2.5rem apart. In progress leads, then every title A to Z. A line above the focused one fades out in 150ms and is never cut, and a shelf's head goes with its first line. The A to Z rail runs down the left margin, # first, in 1.25rem letters; the letter the lit title files under reads in full Paper, and a letter with no titles drops to Faint Paper at 40%.

Search sets its field and on-screen keyboard at the left, 40rem wide, and its result rows at the right. Focus arrives on the field. The rows stay in place at full strength while focus is on the keyboard, and slide one row at a time over 500ms once focus enters them.

Lists (settings, track choice) are full-width lines divided by hairlines, not grids of tiles. Settings facts use a two-column definition grid (12rem terms).

## Elevation & Depth

The system is flat at rest. Depth comes from the artwork behind a graded ink field, not from raised surfaces. A soft dark shadow appears in four places: under film logos, at the side sheet's edge, under the focused picture or Play on the stage, and behind the top line's type over the brightest pictures. The focus lift is the one deliberate break from the flat system, because a lifted card is how every TV shows focus.

The stage's ink field has two states. While the carousel holds the stage it is light and low, so the artwork carries the first view: solid ink only to 14% of the height, 78% at 26%, 38% at 38%, and clear by 50%, plus a left-side wash (60% fading out by 48% of the width) that backs the type. Over the rows, the grids, Search and the title pages it deepens: solid to 35%, then 85%, 45% and 15% ink reaching the top edge, and a left-side wash of 85% fading out by 60%. The light state is a deliberate adaptation to the principle that the library is the hero (PRODUCT principle 5). The ink field has no top band: the top wash is the only ink under the top line.

The top wash is measured, not fixed (`stage/wash.tsx`). Each screen reports the picture it shows. The stage draws it 160px wide into a canvas, cover and anchored to the top as the backdrop is drawn, reads the pixels under the crane, each destination and the cog, takes the 97th-percentile brightest, and sets the least wash that holds Dim Paper at 7.4:1 over it. Full Paper then sits near 12:1. The strength is `--stage-wash`, a registered number that eases on the 900ms re-light, held between 0.3 and 0.94. While a new picture is read, the last strength holds. A picture that cannot be read, because the server sends no CORS headers or the load fails, sets the wash to 0.9. The wash is full strength down to the foot of the line and then an eased ramp, so it never ends on a horizon. Above a wash of 0.72 a soft, very wide shadow (1.75rem blur, no offset) fades in behind the line's type and marks; the lit item drops it.

### Shadow Vocabulary

- **Logo lift** (`drop-shadow(0 0.25rem 1.5rem var(--color-shade))`): under film logos only.
- **Sheet edge** (`box-shadow: -1.5rem 0 4rem var(--color-shade)`): the left edge of a side sheet only.
- **Focus lift** (`box-shadow: 0 2rem 3rem -1rem`, near-black at 95%): under the focused picture and Play on the stage only.
- **Top-line halo** (`text-shadow: 0 0 1.75rem`, House Dark at up to 90%): behind the top line's type and marks over the brightest pictures only.

### Named Rules

**The Ink Field Rule.** Type over artwork always sits on the graded ink field. Never place type on a raw backdrop, and never use a hard stop: the ramp is eased so bright skies fade into ink without a horizon line.

## Shapes

Off the stage every corner is square (radius 0): buttons, cards, images, bands, sheets and progress rules. On the stage one corner, `--sh: 1.5rem` (24px), rounds the pictures of posters and stills, Play, the Dock's panels and highlight, and every item that docks. Bands, tabs, the season underline and the side sheet stay square there too. Form comes from rules and fills, not containers. Hairlines are 2px-equivalent (border width 2) in Paper at 22%; progress and station rules are 0.1875rem to 0.375rem solid bars.

Marks off the stage are small geometric SVG: a half-filled square, an outline square, a hand-drawn pen tick, a solid play triangle, a cog with square teeth for Settings, and the solid Torch Amber square before a problem sentence. The stage's marks are Phosphor (MIT) in its regular weight, the outline, drawn as paths in `ui/glyphs.tsx` with no icon package: the search magnifier, the cog, the caret of the season select and of Home's arrow, Play, and a tick in a ring for seen. No filled icons. Each viewBox is drawn in to the glyph, so a size class is the size the mark reads at. The mapped and decoded squares stay in the note line.

## Components

### Buttons

Three actions and no more, 4.5rem tall. Off the stage they are square and share the focus mark.

- **Play:** Harakiri Red fill, paper type at heading size weight 780, width 118%, with a solid triangle glyph at 0.8em. Used for Play and Resume only. On the stage it takes the 24px corner, weight 600, and the Phosphor play mark at 0.85em. On a series page the episode code follows the verb at 480 ("Resume S7 E9").
- **Quiet:** transparent with a hairline frame (2), paper type at body size weight 560, width 86%. On focus it inverts to a paper fill with ink type and gains the ring and scale. Disabled drops to 40% opacity. On the stage the quiet action is type alone: body size, weight 500, Dim Paper at rest, no frame, so Play is the only shape in the action line.
- **List:** a full-width line with a hairline under it, the choice at heading size weight 700 wide, an optional condensed dim detail beside it. On focus the whole line inverts to paper with ink type and does not scale. On the stage a sheet's line is at least 3.75rem tall, in Dim Paper at rest and in full Paper for the choice showing, and it docks.
- **Focus off the stage:** a 0.1875rem paper outline offset by 0.375rem of ink, plus scale to 1.06, over 260ms on the curtain ease. Because the TV has no pointer, focus styling follows every focus, not only keyboard-visible focus.

### Focus on the stage

Two treatments share the stage, Lift and Dock. Neither draws a ring or an outline, and neither changes the red. Each focusable names its kind with `[data-af]`. Focus is read from a `[data-af-lit]` mark that `ui/focus-lit.ts` moves with DOM focus, so focus still shows while the window is in the background, where Chromium stops matching `:focus`.

- **Lift** is for posters, stills and Play. A picture grows to 1.1 from its centre and Play to 1.08, and the focus lift shadow falls under it. A still's label turns Paper. The rest of the row does not change: no dimming, no glow, no line.
- **Dock** is for everything set in type or drawn as a mark: the top line, quiet actions, the season select, sheet lines, a name in search, A to Z letters and keyboard keys. A group marked `[data-dock]` (the destinations, the keyboard, a side sheet's lines) holds one Paper highlight that slides to the focused item over 220ms, and the item's type turns Ink as the highlight arrives. The highlight waits on the destination you are in, so it enters the top line from there. The destinations and the keyboard sit on a Dock Panel. An item that stands alone (the crane, the cog, a quiet action, the season select, a letter) fills with Paper in place, and its type turns Ink. A letter also grows to 1.1, because it is small.
- Every Lift picture, Play and Dock shape takes the 24px corner (`--sh`).
- The weight rises one step on focus (see Typography, The stage).
- Motion: 240ms on the curtain ease for the growth and the shadow, 200ms linear for colour, fill and weight. Under reduced motion nothing moves, and the end state is the same.
- The search field keeps its own focus: its underline turns Paper.

### Cards

- **Poster** (13.5rem, 2:3): the picture alone for a film or a series, its name spoken rather than printed; a seen tick sits in the picture's bottom-right corner on a shade square (2rem). An episode adds the episode text below.
- **Card text** belongs to episodes only: a caption row (episode code, minutes left, the seen tick) and then the series name. A row with no episode in it shrinks to its pictures.
- **Still** (24rem, 16:9): the picture with a paper progress rule along its bottom edge on a 70% ink track; an episode adds the episode text below, a film shows nothing under its picture.
- **Corner Style:** square. **Background:** Raised Ink placeholder until the artwork loads. **Border:** none. Focus puts the ring and scale on the picture only.

On the stage the cards are distilled further. Each picture takes the 24px corner, and focus is the Lift: the card grows to 1.1 from its centre over the focus lift shadow, and the rest of the row does not change. Minutes left are never printed: the progress rule says how far in.

- **Stage poster** (13.5rem, 2:3): the picture alone for a film or a series, its name spoken. A seen title carries the tick in a ring in the bottom-right corner, on a round shade of its own.
- **Stage still** (24rem, 16:9), for Continue Watching: the picture with its progress rule. Under an episode, the series name and then the code ("S7 E9") at the right. A film shows nothing under its picture.
- **Episode still** (18rem, 16:9), on its series page: the picture with its progress rule, then one line with the episode's number in the season, its name at 500 in Dim Paper, and the seen tick. The season is the select's and the series is the page's, so neither is repeated.
- **Search episode** (24rem, 16:9): the picture, then the episode's own name and the seen tick.
- **A name in search** is a line of type, 22rem by 5rem: the person's name alone, since Jellyfin keeps a role only on each credit. No frame and no count. It docks.

### Inputs / Fields

- **Style:** no box. A condensed uppercase label above, then the value at title size on a bare underline in Faint Paper.
- **Focus:** the underline turns paper and the field fills with Raised Ink, two cues together. The on-screen keyboard sits beneath, with Raised Ink keys; the submit key adds a hairline frame and goes wide and heavy. On the stage the field's focus is its underline turning Paper, and the keyboard sits on a Dock Panel whose highlight slides between the keys.
- **Error:** a Torch Amber square before a plain sentence saying what went wrong and what to do.

### Navigation

The crane from the app icon (`CraneMark`, 3.25rem tall, transparent: Paper stroke, Harakiri Red dot, named "harakiri" for assistive tech) sits alone top left; Settings is a cog mark with square teeth (2.25rem in a 3.5rem square, named "Settings" for assistive tech) top right, in full Paper so it holds over a bright sky; on focus the square inverts to paper with an ink cog and takes the ring and scale. Back is the gamepad B button; there is no on-screen back control.

On the stage the crane and the cog stand at the two ends of the top line, and both dock like every top-line item. The crane is Home: it takes focus, and its red dot stays red. The cog is Phosphor's, 2.125rem in a 3.5rem square. Between them sit Movies, the search mark (1.875rem in a 3.5rem square, named "Search") and Shows, set at 1.625rem, on one Dock Panel. Back climbs one step at a time towards Home's top line, and Back there opens the exit sheet ("Leave harakiri?", with Stay focused). Menu opens Settings.

### Note Line (signature)

One line of facts under the title: year, runtime, picture, sound, and the seen tick at its end when the title is seen. Over a grid and in Search the original title, when there is one, leads the line, and on a series page the line is the original title and the first year. The facts are Dim Paper at 500, 1.5rem, spaced 1.25em apart, with no boxes and no separators. Picture and sound formats are drawn as their own logos, painted in the text colour from a luminance mask so they stay paper on ink: Dolby Vision, HDR10, HDR10+, Dolby Atmos, Dolby TrueHD, Dolby Digital Plus, Dolby Digital and DTS (DTS-HD names its tier in words beside the DTS logo, since its stacked logo cannot be read this small). Formats with no logo (DTS:X, HLG, SDR, PCM, FLAC, Opus, AAC), resolutions and channel counts stay words. A fact harakiri changes leads with its mark: a half-filled square for mapped, an outline square for decoded; the word is kept for assistive tech and as a tooltip. Every fact carries its whole meaning in words for assistive tech. The line sits low in the hierarchy on purpose: the film is the content, its quality is a footnote.

### Section Tabs

Rows and the track sheet head each section with paper type led by a short red tab (0.5rem by 1.5em), followed by a hairline and a title count at the far right. Settings and onboarding keep the margin's rotated section tab. On the stage the tab is a fine rule, 0.3125rem wide and 1.25em tall, before the head's name, and nothing follows the name: no hairline and no count, because the row shows how much is in it.

### Carousel

Home's featured film holds the stage with Play focused. The carousel shows 5 films, chosen at random from films with both a backdrop and a logo, HDR films first, in one order for the session. Each featured film holds for 8 seconds, then the next takes the stage; moving between Play and Details leaves the hold running, and a press within 800ms of a change the owner did not make is ignored. Under reduced motion it never advances on its own. The hold is shown by the film bar and nothing else: one segment per featured film, as wide as Play and Details together, 0.1875rem tall in Paper at 20% with gaps of 0.375rem, its ends round. Segments before the film on stage are full in Dim Paper, its own fills over the hold, and the ones after it are empty. Down from the actions lands on the segment of the film on stage; Left and Right put each film on stage as focus reaches it; Up returns to Play; Down again reaches the rows, and Up from the first row comes back to the bar. A focused segment thickens to 0.5rem, its track at Paper 35% and its fill full Paper. When the next film takes the stage while focus is on the bar, focus moves along with it. With one film there is no bar. There is no preview of the next film. The quiet action beside Play reads "Details" and opens the title page. Backdrops cross-fade with a 900ms re-light (from 55% brightness) rather than cutting to black.

The block over the stage only changes while nobody sees it. Leaving the stage, it fades out in 100ms as it lifts, and comes back over 420ms on the curtain ease only once the focused card is lit, its full title has landed and its logo has decoded (at most 600ms of waiting), so the carousel's title never shows in the rows' layout. Returning to the stage runs the same dip the other way, and a new card or the next featured film does too. Fresher data for the title on show (badges arriving) fills in place.

### Film Page

The film's logo, one note line, the overview (three lines at most, 56ch), and Play or Resume, focused on arrival and alone on its line. Under it the quiet line: From the start for a film begun, Sound only where the file offers a choice, and Subtitles. Each quiet action sets its name a step back from its value ("Sound English · TrueHD Atmos 7.1"), and Sound and Subtitles open a side sheet. The note line follows the sound chosen. Up from Play reaches the destination the page opened over.

### Series Page

The page exists to choose an episode and start it. It reads like a printed programme, not a storefront. Top to bottom:

1. The series logo, or its name in type only where the library has no logo.
2. One note line: the original title, when it has one, and the first year.
3. The overview, two lines at most, 56ch.
4. Play or Resume with the next episode's code ("Resume S7 E9"), focused on arrival.
5. The season select: the red tab, the season's name and a caret. It opens a side sheet of seasons with Specials last, and the season showing keeps the red underline there. A season seen through carries the seen mark; its counts are spoken, not printed.
6. The season's episodes as episode stills, opening with Next up leading, so the episode Play starts is in view.

The page shows no badges, no counts, no minutes, and no episode title beside Play: the select names the season, the ticks show what is seen, Play's code names the episode, and the progress rule says how far in.

**The Distilled Programme Rule.** A screen prints what helps choose and start. A fact shown elsewhere on the screen is not repeated. A count the screen already shows is not printed.

### Screening Handoff (signature)

Before playback hands off to the player, the screen moves through three stations in fixed order: House, Programme, Picture. The ground is House Dark; the backdrop dims on the house ease over 1.2s while the main process asks the server how it will send the file. The programme slug then states the server's own signal path at title size condensed, held 3s so it can be read from the couch; then the picture takes over. A native leg is stated bare ("TrueHD Atmos bitstream"); a mapped or decoded leg already says so in words and adds its mark. When the server transcodes, the slug reads "Server transcode" with a sentence led by the Torch Amber square giving its reasons in plain words; when the server could not read the file, a sentence led by the Torch Amber square says so instead. A start that fails says so the same way. Station names sit above 9rem bars that fill paper as each is reached. After an episode plays to its end, the same screen offers the next one: "Next" beside its code and title, with Play focused.

## Do's and Don'ts

### Do:

- **Do** size everything in rem so it scales with screen height (1rem is 100vh / 67.5), and keep content inside the 5vw by 5vh safe frame.
- **Do** show focus with two cues. On the stage: a growth plus the focus lift shadow under a picture or Play (Lift), or the Paper highlight or fill with the type turned Ink (Dock). Off the stage: the paper outline with scale, or a full paper inversion. Never only a colour change.
- **Do** leave the items around the focused one as they are: focus is the focused item's own Lift or Dock.
- **Do** set the stage in `--font-stage` at one width, ranked by size, weight and tone. Off the stage, set names wide (118 to 125%) and facts condensed (72%) with tabular figures.
- **Do** mark signal state by shape only where harakiri changes the signal (half square mapped, outline square decoded), with the word kept for assistive tech and as a tooltip. Native facts carry no mark.
- **Do** keep the note line quiet (Dim Paper at 500, no boxes): the film is the content.
- **Do** put type over artwork only on the eased ink field.
- **Do** dim only the pictures of inactive rows; keep their type at full contrast.
- **Do** keep the handoff stations in order: House, then Programme, then Picture.
- **Do** respect reduced motion: no auto-advancing carousel, no transitions.

### Don't:

- **Don't** use Harakiri Red for anything but the section tab on Settings and onboarding, the tab before row and sheet heads, the Welcome band, the underline of the season showing, text selection, the Play and Resume fill, and the player's state tile.
- **Don't** set a line of type on a red block other than Play and Resume, make a tab or band focusable, or show focus by changing the red; focus on red is the paper ring and scale off the stage and the Lift on it.
- **Don't** run the margin band the full height of the screen; it is a tab as tall as its section name. Only Welcome runs it full height.
- **Don't** round corners off the stage, or use any corner but the 24px `--sh` on it. Don't put titles on floating cards.
- **Don't** draw a ring, an outline or a frame round the focused item on the stage, and don't dim, mark or move the items around it.
- **Don't** use colour alone to carry focus, state or errors.
- **Don't** use red for errors or warnings; problems carry the Torch Amber square and words.
- **Don't** restart the carousel's hold on a move between Play and Details, or advance it at all under reduced motion.
- **Don't** add shadows beyond the logo lift, the sheet edge, the focus lift and the top-line halo.
- **Don't** set an uppercase tracked label above a heading as decoration; labels only name the value beside or below them.
- **Don't** use the film the product is named after, or its imagery, as decoration.
- **Don't** turn the red into blood imagery: no drips, splatter or wounds. It is a colour, not a motif.
