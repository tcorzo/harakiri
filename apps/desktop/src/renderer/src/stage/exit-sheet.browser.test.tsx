import { getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import type { HarakiriBridge, LauncherStatus, UpdateStatus } from "../../../shared/bridge";
import {
  continueWatchingQuery,
  featuredQuery,
  filmsQuery,
  recentQuery,
  showsQuery,
} from "../data/queries";
import type { SignedIn } from "../data/session";
import { rawFilm } from "../test/items";
import { startSpatial, stopSpatial } from "../test/spatial";
import { renderStage, stageBridge } from "../test/stage";
import { focusFirst } from "../ui/focus";
import { destinationKey, destinationPath } from "./destinations";

/** Home with one film on its stage and no rows. */
const seedHome = (queryClient: QueryClient, ctx: SignedIn): void => {
  queryClient.setQueryData(featuredQuery(ctx).queryKey, [rawFilm(1)]);

  for (const query of [continueWatchingQuery, recentQuery, showsQuery, filmsQuery]) {
    queryClient.setQueryData(query(ctx).queryKey, []);
  }
};

const button = (name: string) => page.getByRole("button", { name, exact: true });
const sheet = () => page.getByRole("region", { name: "Leave harakiri?", exact: true });

const press = async (key: string): Promise<void> => {
  await userEvent.keyboard(`{${key}}`);
};

const crane = destinationKey("home");

/** Home, with Back pressed on its top line's crane: the sheet is open, with Stay focused. */
const openSheet = async (bridge: Partial<HarakiriBridge>): Promise<void> => {
  await renderStage({ at: destinationPath.home, seed: seedHome, bridge });
  await expect.poll(() => focusFirst(crane)).toBe(true);
  await press("Escape");
  await expect.element(sheet()).toBeVisible();
  await expect.poll(getCurrentFocusKey).toBe("exit-stay");
};

const updatesAt = (status: UpdateStatus): Pick<HarakiriBridge, "updates"> => ({
  updates: { ...stageBridge.updates, status: async () => await Promise.resolve(status) },
});

describe("leaving from Home", () => {
  const quit = vi.fn<() => Promise<void>>(async () => {
    await Promise.resolve();
  });

  const bridge = { app: { quit }, ...updatesAt({ state: "ready", version: "0.3.0" }) };

  beforeEach(() => {
    quit.mockClear();
    startSpatial();
  });

  afterEach(stopSpatial);

  it("asks with Stay focused, says what quitting installs, and Back stays", async () => {
    await openSheet(bridge);

    await expect.element(button("Stay")).toHaveFocus();
    await expect
      .element(
        page
          .getByRole("button", { name: /^Quit harakiri/u })
          .getByText("Installs 0.3.0 as it closes")
      )
      .toBeVisible();

    await press("Escape");
    await expect.element(sheet()).not.toBeInTheDocument();
    await expect.poll(getCurrentFocusKey).toBe(crane);
    expect(quit).not.toHaveBeenCalled();
  });

  it("Stay closes the sheet and returns to the crane", async () => {
    await openSheet(bridge);

    await press("Enter");
    await expect.element(sheet()).not.toBeInTheDocument();
    await expect.poll(getCurrentFocusKey).toBe(crane);
    expect(quit).not.toHaveBeenCalled();
  });

  it("Quit harakiri quits once", async () => {
    await openSheet(bridge);

    await press("ArrowDown");
    await expect.poll(getCurrentFocusKey).toBe("exit-quit");
    await press("Enter");

    await vi.waitFor(() => {
      expect(quit).toHaveBeenCalledOnce();
    });
  });

  it("once Stay is pressed, Quit harakiri cannot answer while the sheet leaves", async () => {
    await openSheet(bridge);

    await press("Enter");
    await press("ArrowDown");
    await press("Enter");

    await expect.element(sheet()).not.toBeInTheDocument();
    await expect.poll(getCurrentFocusKey).toBe(crane);
    expect(quit).not.toHaveBeenCalled();
  });
});

describe("a launcher card that arrives under the open exit sheet", () => {
  beforeEach(startSpatial);
  afterEach(stopSpatial);

  it("leaves focus, the d-pad and Back with the sheet", async () => {
    const launcher = Promise.withResolvers<LauncherStatus>();

    await openSheet({
      ...updatesAt({ state: "unsupported" }),
      launcher: { ...stageBridge.launcher, status: async () => await launcher.promise },
    });

    launcher.resolve({ state: "offered", name: "Steam", launchHint: "hint", retryHint: "retry" });
    await expect
      .element(page.getByRole("region", { name: "Play harakiri from Steam" }))
      .toBeVisible();
    await expect.poll(getCurrentFocusKey).toBe("exit-stay");

    await press("ArrowDown");
    await expect.poll(getCurrentFocusKey).toBe("exit-quit");

    await press("Escape");
    await expect.element(sheet()).not.toBeInTheDocument();
    await expect.poll(getCurrentFocusKey).toBe(crane);
  });
});
