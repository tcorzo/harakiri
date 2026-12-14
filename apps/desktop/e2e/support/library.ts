import type { Locator, Page } from "@playwright/test";

import { cardName, expect, expectFocus } from "./harakiri";
import type { FocusedControl } from "./harakiri";
import { ITEMS, spokenTitle } from "./jellyfin";
import type { Jellyfin, PickedItem, ShownItem } from "./jellyfin";

/** Home's Play, named by the film on its stage. Home never resumes: its Play starts where the film stands. */
export const carouselPlay = /^Play (?<title>.+)$/u;

/** The section around Home's Play, Details and carousel's bar while the stage holds its film. */
export const stageSection = "Tonight's screening";

export const main = (page: Page, name: string) => page.getByRole("main", { name, exact: true });

/**
 * Waits for Home, its rows, and focus on the stage's Play, as every launch with a session lands.
 * The rows arrive after the stage (each row is its own query), and a Down pressed before they mount
 * has nowhere to go.
 */
export const openLibrary = async (page: Page): Promise<FocusedControl> => {
  await expect(main(page, "Library")).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByRole("region", { name: "Recently Added", exact: true }).getByRole("button").first()
  ).toBeVisible({ timeout: 20_000 });
  const focus = await expectFocus(page, carouselPlay, 10_000);
  expect(focus.route).toBe("/library");
  expect(focus.section).toBe(stageSection);

  return focus;
};

/**
 * From Home's Play, along the top line to its cog and into Settings: Up reaches the search mark over
 * Play, and the cog closes the line on the right, past Shows.
 */
export const openSettings = async (page: Page): Promise<void> => {
  await page.keyboard.press("ArrowUp");
  await expectFocus(page, "Search");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "Shows");
  await page.keyboard.press("ArrowRight");
  await expectFocus(page, "Settings");
  await page.keyboard.press("Enter");
  await expect(main(page, "Settings")).toBeVisible();
};

/**
 * An SDR film of 6 to 20 minutes with a resume point played just now leads Continue Watching, so a
 * test knows the first card without depending on what the owner last watched. Its user data is
 * put back at teardown.
 */
export const leadContinueWatching = async (
  jellyfin: Jellyfin,
  preserveUserData: (id: PickedItem["id"]) => Promise<void>,
  seconds = 120
): Promise<{ item: PickedItem; shown: ShownItem }> => {
  const item = await jellyfin.pickItem(ITEMS.sdrH264ShortFilm);
  await preserveUserData(item.id);
  await jellyfin.seedResume(item.id, seconds);
  const [leading] = await jellyfin.resumeIds();
  expect(leading).toBe(item.id);

  return { item, shown: await jellyfin.item(item.id) };
};

/** A segment of the carousel's bar: named by its film alone, unlike the actions above it. */
export const filmSegment = /^(?!Play |Details for ).+$/u;

/**
 * From the stage's actions, one `move` down lands on the film on stage in the carousel's bar, still in
 * tonight's screening; the rows are the move after it.
 */
export const toFilmBar = async (
  page: Page,
  move: () => Promise<void> = async () => {
    await page.keyboard.press("ArrowDown");
  }
): Promise<FocusedControl> => {
  await move();
  const focus = await expectFocus(page, filmSegment);
  expect(focus.section).toBe(stageSection);

  return focus;
};

/** From Home: Down through the carousel's bar to the first Continue Watching card, then Enter, landing on the film page's Resume. */
export const openFirstResumed = async (page: Page, shown: ShownItem): Promise<void> => {
  await openLibrary(page);
  await toFilmBar(page);
  await page.keyboard.press("ArrowDown");
  await expectFocus(page, cardName(spokenTitle(shown)));
  await page.keyboard.press("Enter");
  await expect(main(page, shown.Name)).toBeVisible();
  const focus = await expectFocus(page, `Resume ${shown.Name}`, 10_000);
  expect(focus.route).toBe(`/title/${shown.Id}`);
};

/**
 * A film's still shows how far it was watched by its rule alone: the rule along the picture's foot
 * is as long as the server's resume point says, and the card prints no text at all (no minutes
 * left, no name: the stage above names the focused card).
 */
export const expectResumeShown = async (card: Locator, shown: ShownItem): Promise<void> => {
  expect(shown.Type).toBe("Movie");

  const played = (shown.UserData?.PlayedPercentage ?? 0) / 100;
  expect(played).toBeGreaterThan(0);
  const rule = card.locator('[style*="scaleX"]');
  await expect(rule).toHaveCount(1);

  const scale = await rule.evaluate((node) =>
    Number(/scaleX\((?<x>[\d.]+)\)/u.exec(node.getAttribute("style") ?? "")?.groups?.x)
  );

  expect(scale).toBeCloseTo(played, 3);
  await expect(card).toHaveText(/^$/u);
};
