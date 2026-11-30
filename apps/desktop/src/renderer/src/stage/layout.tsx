import { ItemId } from "@harakiri/jellyfin";
import {
  doesFocusableExist,
  FocusContext,
  getCurrentFocusKey,
  useFocusable,
} from "@noriginmedia/norigin-spatial-navigation";
import { Outlet, useNavigate, useRouter } from "@tanstack/react-router";
import { Suspense, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { match } from "ts-pattern";

import { useActionHandler } from "../input/handlers";
import { shelfCardKey, shelfRowKey } from "../shelf/keys";
import { currentFocusKey, focusFirst } from "../ui/focus";
import { useFocusLit } from "../ui/focus-lit";
import { backMove } from "./back";
import type { BackPlace } from "./back";
import { useStagePlace } from "./current";
import { destinationKey, destinationPath, peopleRowId, titleRoute } from "./destinations";
import type { Destination } from "./destinations";
import { ExitSheet } from "./exit-sheet";
import { useGoTo } from "./navigate";
import { focusWhenMounted, useReturns } from "./returns";
import { TopLine } from "./top-line";
import { BackdropReportProvider, haloFor, TopWash, useTopWash } from "./wash";

import "../ui/stage.css";
import "./top-line.css";

declare module "react" {
  interface CSSProperties {
    /** The top wash's strength, 0 to 1 (`top-line.css`). */
    readonly "--stage-wash"?: number;
    /** The halo behind the top line's type, 0 to 1. */
    readonly "--stage-halo"?: number;
  }
}

/** What a path shows on the stage: a destination, a title page, or neither (Settings, a screening). */
type PathPlace = { readonly destination: Destination } | { readonly title: ItemId } | null;

/** While a screen's first data is on its way: the house at rest under the top line. */
const InkHold = () => <div aria-busy="true" className="bg-ink absolute inset-0" />;

/**
 * The stage: every screen under the top line and its measured wash. It owns:
 * - Back, as the one `page`-layer claim on the stage. A screen mounts after the layout whenever the
 *   destination changes, so a screen's own page claim would answer before the layout's. Screens
 *   claim Back only at the `overlay` layer, for something drawn over them that must be answered.
 * - Menu, which opens Settings, and the exit sheet that Back on Home's top line asks with.
 * - Returns: leaving a destination or a title page for anything records the focus it was left on,
 *   and opening a title from a destination forgets the title's, so it opens fresh.
 * - The focus floor: when nothing on the stage holds focus as it mounts, the top line takes it.
 */
export const StageLayout = () => {
  useFocusLit();

  const router = useRouter();
  const navigate = useNavigate();
  const goTo = useGoTo();
  const place = useStagePlace();
  const current = place.route === "title" ? place.from : place.destination;

  // The backdrop on screen, and the top wash measured against it under the top line.
  const [art, setArt] = useState<string | null>(null);
  const line = useRef<HTMLElement>(null);
  const wash = useTopWash(art, line);

  // The exit sheet, while it is open: the top-line key Back opened it from.
  const [leaving, setLeaving] = useState<string | null>(null);

  const { ref, focusKey } = useFocusable<object, HTMLDivElement>({
    focusKey: "a-root",
    trackChildren: true,
    forceFocus: true,
  });

  // Settings is outside the stage, pushed, so its Back returns here.
  const openSettings = useCallback(() => {
    void navigate({ to: "/settings" });
  }, [navigate]);

  // Fires before the location changes, while the screen being left still holds focus.
  useEffect(() => {
    const placeAt = (pathname: string): PathPlace => {
      const [, params, route] = router.getMatchedRoutes(pathname);
      const destination = route?.options.staticData?.destination;

      if (destination !== undefined) {
        return { destination };
      }

      const title = ItemId.safeParse(params.id);

      return route?.id === titleRoute.id && title.success ? { title: title.data } : null;
    };

    return router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
      if (fromLocation === undefined) {
        return;
      }

      const left = placeAt(fromLocation.pathname);
      const going = placeAt(toLocation.pathname);
      const returns = useReturns.getState();

      if (left !== null && "destination" in left && going !== null && "title" in going) {
        returns.forgetTitle(going.title);
      }

      const key = currentFocusKey();

      if (left === null || key === null) {
        return;
      }

      if ("destination" in left) {
        returns.leave(left.destination, key);
      } else {
        returns.leaveTitle(left.title, key);
      }
    });
  }, [router]);

  const floor = useEffectEvent(() => {
    if (!doesFocusableExist(getCurrentFocusKey())) {
      focusFirst(destinationKey(current));
    }
  });

  // A frame later: norigin sets focus asynchronously, so the screen's own arrival, asked for in
  // this same commit, has not landed yet.
  useEffect(() => {
    const frame = requestAnimationFrame(floor);

    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  useActionHandler("menu", openSettings);

  useActionHandler("back", () => {
    const pressed: BackPlace =
      place.route === "title"
        ? { ...place, canGoBack: router.history.canGoBack() }
        : { ...place, focusKey: currentFocusKey() };

    match(backMove(pressed))
      .with({ do: "history-back" }, () => {
        router.history.back();
      })
      .with({ do: "go" }, ({ destination }) => {
        goTo(destination);
        // The top line stays mounted, so it holds focus while the destination opens fresh.
        focusFirst(destinationKey(destination));
      })
      .with({ do: "drop-person" }, ({ person }) => {
        void navigate({
          from: destinationPath.search,
          to: destinationPath.search,
          search: (search) => ({ ...search, person: undefined }),
          replace: true,
        });
        // The results come back with the people row: the name you chose, or the row it was in.
        focusWhenMounted([shelfCardKey(peopleRowId, person), shelfRowKey(peopleRowId)], () => {
          focusFirst(destinationKey("search"));
        });
      })
      .with({ do: "focus" }, ({ key }) => {
        focusFirst(key, destinationKey(current));
      })
      .with({ do: "leave" }, () => {
        // With no focus to go back to, Stay returns to the destination on the top line.
        setLeaving(currentFocusKey() ?? destinationKey(current));
      })
      .exhaustive();
  });

  return (
    <FocusContext.Provider value={focusKey}>
      <div
        ref={ref}
        data-stage=""
        className="bg-ink relative h-screen w-screen overflow-hidden"
        style={{ "--stage-wash": wash, "--stage-halo": haloFor(wash) }}
      >
        <div className="absolute inset-0">
          <BackdropReportProvider value={setArt}>
            <Suspense fallback={<InkHold />}>
              <Outlet />
            </Suspense>
          </BackdropReportProvider>
        </div>
        <TopWash />
        <TopLine ref={line} current={current} onPick={goTo} onSettings={openSettings} />
        {leaving === null ? null : (
          <ExitSheet
            onStay={() => {
              setLeaving(null);
              focusFirst(leaving, destinationKey(current));
            }}
          />
        )}
      </div>
    </FocusContext.Provider>
  );
};
