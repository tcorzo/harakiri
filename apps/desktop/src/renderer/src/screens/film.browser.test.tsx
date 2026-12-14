import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { rawItemQuery } from "../data/queries";
import { playKey } from "../stage/destinations";
import { expectPaths } from "../test/dpad";
import { idOf, rawFilm } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage } from "../test/stage";

/** Half of the invented film's 120 minutes, in ticks. */
const halfway = 36_000_000_000;

/** A 4K Dolby Vision film halfway through, with two sound tracks and one subtitle track. */
const film = {
  ...rawFilm(1, { resume: 0.5, backdrop: true, logo: true }),
  MediaSources: [
    {
      MediaStreams: [
        {
          Type: "Video" as const,
          Index: 0,
          Width: 3840,
          Height: 2160,
          VideoRange: "HDR" as const,
          VideoRangeType: "DOVIWithHDR10" as const,
        },
        {
          Type: "Audio" as const,
          Index: 1,
          Codec: "truehd",
          Profile: "Dolby TrueHD + Dolby Atmos",
          Channels: 8,
          Language: "eng",
          IsDefault: true,
        },
        { Type: "Audio" as const, Index: 2, Codec: "ac3", Channels: 6, Language: "jpn" },
        { Type: "Subtitle" as const, Index: 3, Codec: "subrip", Language: "eng" },
      ],
    },
  ],
};

const id = idOf(film);

/** The film, its file saying which subtitle it prefers. */
const preferring = (subtitle: number) => ({
  ...film,
  MediaSources: film.MediaSources.map((source) => ({
    ...source,
    DefaultSubtitleStreamIndex: subtitle,
  })),
});

const openFilm = async (from = "movies", item: typeof film = film) =>
  await renderStage({
    at: `/title/${id}?from=${from}`,
    seed: (queryClient, ctx) => {
      queryClient.setQueryData(rawItemQuery(ctx, id).queryKey, item);
    },
  });

describe("the film page", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("names the film by its logo, never in type", async () => {
    await openFilm();

    const heading = page.getByRole("heading", { name: "Film 1" });

    await expect.element(heading.getByRole("img", { name: "Film 1" })).toBeVisible();
    // The logo's alt text names it; no letter of the name is set as type.
    expect(heading.element().textContent).toBe("");
  });

  it("reads the file's picture and sound in its notes", async () => {
    await openFilm();

    await expect.element(page.getByText("4K Dolby Vision", { exact: true })).toBeInTheDocument();
    await expect.element(page.getByText("TrueHD Atmos 7.1", { exact: true })).toBeInTheDocument();
    // harakiri maps Dolby Vision to HDR10, but the notes say only what the file is: the screening
    // handoff is where the signal path is stated.
    expect(page.getByText("mapped", { exact: true }).elements()).toStrictEqual([]);
  });

  it("arrives on Resume, which keeps its line and goes up to the destination it came from", async () => {
    await openFilm();

    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    expect(getCurrentFocusKey()).toBe(playKey);

    await expectPaths([
      { from: playKey, press: ["left"], lands: playKey },
      { from: playKey, press: ["right"], lands: playKey },
      { from: playKey, press: ["up"], lands: "a-dest-movies" },
    ]);
  });

  it("resumes on the sound track chosen in the sheet, and its notes follow the choice", async () => {
    const { router } = await openFilm();

    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    // Down to the quiet line (From the start), then right to Sound.
    await userEvent.keyboard("{ArrowDown}{ArrowRight}");
    await expect
      .element(page.getByRole("button", { name: "Sound: English · TrueHD Atmos 7.1" }))
      .toHaveFocus();
    await userEvent.keyboard("{Enter}");

    const japanese = page.getByRole("button", { name: "Japanese · AC3 5.1" });
    await expect.element(japanese).toBeVisible();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(japanese).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByRole("button", { name: "Sound: Japanese · AC3 5.1" }))
      .toHaveFocus();
    await expect.element(page.getByText("AC3 5.1", { exact: true })).toBeInTheDocument();

    await userEvent.keyboard("{ArrowUp}");
    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${id}`);
    expect({ ...router.state.location.search }).toStrictEqual({
      start: halfway,
      audio: 2,
      subtitle: -1,
    });
  });

  it("plays from the start on its quiet action", async () => {
    const { router } = await openFilm();

    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(page.getByRole("button", { name: "Play from the start" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${id}`);
    expect({ ...router.state.location.search }).toStrictEqual({ start: 0, audio: 1, subtitle: -1 });
  });

  it("keeps the subtitle choice, and Back in the sheet leaves the page where it was", async () => {
    const { router } = await openFilm("home");

    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowRight}{ArrowRight}");
    await expect.element(page.getByRole("button", { name: "Subtitles: Off" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    const english = page.getByRole("button", { name: "English" });
    await expect.element(english).toBeVisible();
    await userEvent.keyboard("{Escape}");

    // The sheet answers Back itself: the page stays, and focus returns to what opened it.
    await expect.element(page.getByRole("button", { name: "Subtitles: Off" })).toHaveFocus();
    expect(router.state.location.pathname).toBe(`/title/${id}`);

    await userEvent.keyboard("{Enter}");
    await expect.element(english).toBeVisible();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect.element(page.getByRole("button", { name: "Subtitles: English" })).toHaveFocus();
  });

  it("starts on the subtitle the file prefers, and plays with it", async () => {
    const { router } = await openFilm("movies", preferring(3));

    await expect.element(page.getByRole("button", { name: "Subtitles: English" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${id}`);
    expect({ ...router.state.location.search }).toStrictEqual({
      start: halfway,
      audio: 1,
      subtitle: 3,
    });
  });

  it("starts on Off when the subtitle the file prefers is not one it has", async () => {
    const { router } = await openFilm("movies", preferring(9));

    await expect.element(page.getByRole("button", { name: "Subtitles: Off" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${id}`);
    expect({ ...router.state.location.search }).toStrictEqual({
      start: halfway,
      audio: 1,
      subtitle: -1,
    });
  });

  it("takes neither Menu nor Play/Pause while a track sheet is open", async () => {
    const { router } = await openFilm();

    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowRight}{Enter}");

    const sheet = page.getByRole("region", { name: "Sound" });
    await expect.element(sheet).toBeVisible();
    await userEvent.keyboard("{ContextMenu}");

    expect(router.state.location.pathname).toBe(`/title/${id}`);
    await expect.element(sheet).toBeVisible();
  });

  it("returns from a screening to the action that started it", async () => {
    const { router } = await openFilm();

    await expect.element(page.getByRole("button", { name: "Resume Film 1" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(page.getByRole("button", { name: "Play from the start" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => router.state.location.pathname).toBe(`/screening/${id}`);

    router.history.back();

    await expect.element(page.getByRole("button", { name: "Play from the start" })).toHaveFocus();
  });
});
