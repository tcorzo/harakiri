import { QueryClient } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import type { BaseItemDto, MediaSourceInfo } from "./generated/types.gen";
import { AccessToken, DeviceId, ItemId, ServerUrl, UserId } from "./ids";
import {
  continueWatchingQuery,
  creditsQuery,
  episodesQuery,
  filmsQuery,
  heroQuery,
  itemQuery,
  latestQuery,
  nextUpQuery,
  ownEpisodes,
  publicUsersQuery,
  resumeQuery,
  searchQuery,
  seasonEpisodesQuery,
  seasonsQuery,
  sectionsQuery,
  serverInfoQuery,
  seriesNextUpQuery,
  showQuery,
} from "./library";
import { createJellyfinClient } from "./session";

const USER = "5f2a9c1e0b7d4e3fa8c6d1b2e9f04a7c";
const server = ServerUrl.parse("http://jf.test");

const identity = {
  client: "Harakiri",
  device: "TV",
  deviceId: DeviceId.parse("dev-1"),
  version: "0.1.0",
};

const ctx = {
  client: createJellyfinClient(server, identity, AccessToken.parse("tok")),
  userId: UserId.parse(USER),
};

const SERIES = ItemId.parse("0123456789abcdef0123456789abcdef");
const SEASON = ItemId.parse("fedcba9876543210fedcba9876543210");
const PERSON = ItemId.parse("00000000000000000000000000000abc");

const LISTED =
  "enableImageTypes=Primary&enableImageTypes=Backdrop&enableImageTypes=Logo&enableImageTypes=Thumb&imageTypeLimit=1&fields=Overview&fields=OriginalTitle&fields=SortName";

const received: { url: string; auth: string | null }[] = [];

/** A body for one path (`/Items`), or one path and item types (`/Items#Movie`), before the defaults. */
const routes = new Map<string, unknown>();

const hdr = {
  MediaStreams: [{ Type: "Video", Width: 3840, VideoRange: "HDR", VideoRangeType: "HDR10" }],
} satisfies MediaSourceInfo;

const sdr = {
  MediaStreams: [{ Type: "Video", Width: 1920, VideoRange: "SDR", VideoRangeType: "SDR" }],
} satisfies MediaSourceInfo;

interface ItemsBody {
  Items: BaseItemDto[];
}

let itemsBody: ItemsBody = { Items: [] };

const fresh = () => new QueryClient();

const mock = setupServer(
  http.get("http://jf.test/*", ({ request }) => {
    const url = new URL(request.url);
    received.push({
      url: `${url.pathname}${url.search}`,
      auth: request.headers.get("Authorization"),
    });

    const types = url.searchParams.getAll("includeItemTypes").join(",");
    const routed = routes.get(`${url.pathname}#${types}`) ?? routes.get(url.pathname);

    if (routed !== undefined) {
      return HttpResponse.json(routed);
    }

    if (url.pathname === "/Items") {
      return HttpResponse.json(itemsBody);
    }

    if (url.pathname === "/Items/Latest" || url.pathname === "/Users/Public") {
      return HttpResponse.json([]);
    }

    if (url.pathname === "/System/Info/Public") {
      return HttpResponse.json({ ServerName: "jf", Version: "12.4.0" });
    }

    if (url.pathname.startsWith("/Items/")) {
      return HttpResponse.json({ Id: SERIES, Name: "Fixture Film" });
    }

    return HttpResponse.json({ Items: [] });
  })
);

describe("library queries", () => {
  beforeAll(() => {
    mock.listen({ onUnhandledFrame: "error" });
  });

  afterEach(() => {
    received.length = 0;
    itemsBody = { Items: [] };
    routes.clear();
  });

  afterAll(() => {
    mock.close();
  });

  it("heroQuery asks for random movies that have a backdrop and a logo, with media sources, and leads with HDR", async () => {
    itemsBody = {
      Items: [
        { Id: "a", MediaSources: [sdr] },
        { Id: "b", MediaSources: [hdr] },
        { Id: "c" },
        { Id: "d", MediaSources: [hdr] },
        { Id: "e", MediaSources: [sdr] },
        { Id: "f", MediaSources: [sdr] },
      ],
    };
    const films = await fresh().query(heroQuery(ctx));
    expect(films.map((film) => film.Id)).toStrictEqual(["b", "d", "a", "c", "e"]);
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Items?userId=${USER}&includeItemTypes=Movie&recursive=true&imageTypes=Backdrop&imageTypes=Logo&enableImageTypes=Backdrop&enableImageTypes=Logo&imageTypeLimit=1&fields=MediaSources&sortBy=Random&limit=12`,
    ]);
    expect(received[0]?.auth).toBe(
      'MediaBrowser Client="Harakiri", Device="TV", DeviceId="dev-1", Version="0.1.0", Token="tok"'
    );
  });

  it("resumeQuery asks for video in progress with landscape art", async () => {
    await fresh().query(resumeQuery(ctx));
    expect(received.map((request) => request.url)).toStrictEqual([
      `/UserItems/Resume?userId=${USER}&mediaTypes=Video&enableImageTypes=Primary&enableImageTypes=Thumb&enableImageTypes=Backdrop&imageTypeLimit=1&limit=16`,
    ]);
  });

  it("nextUpQuery asks for next episodes with landscape art", async () => {
    await fresh().query(nextUpQuery(ctx));
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Shows/NextUp?userId=${USER}&enableImageTypes=Primary&enableImageTypes=Thumb&enableImageTypes=Backdrop&imageTypeLimit=1&limit=16`,
    ]);
  });

  it("latestQuery asks for recently added films and shows with posters", async () => {
    await fresh().query(latestQuery(ctx));
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Items/Latest?userId=${USER}&includeItemTypes=Movie&includeItemTypes=Series&enableImageTypes=Primary&imageTypeLimit=1&limit=16`,
    ]);
  });

  it("sectionsQuery groups one random page of films and series into the six largest genres", async () => {
    itemsBody = {
      Items: [
        { Id: "1", Genres: ["Drama", "Crime"] },
        { Id: "2", Genres: ["Drama"] },
        { Id: "3", Genres: ["Comedy", "Drama"] },
        { Id: "4", Genres: ["Crime"] },
        { Id: "5", Genres: ["Action"] },
        { Id: "6", Genres: ["Western"] },
        { Id: "7", Genres: ["Horror"] },
        { Id: "8", Genres: ["Animation"] },
        { Id: "9" },
      ],
    };
    const sections = await fresh().query(sectionsQuery(ctx));
    expect(sections.map(({ title, items }) => [title, items.map((item) => item.Id)])).toStrictEqual(
      [
        ["Drama", ["1", "2", "3"]],
        ["Crime", ["1", "4"]],
        ["Action", ["5"]],
        ["Animation", ["8"]],
        ["Comedy", ["3"]],
        ["Horror", ["7"]],
      ]
    );
    expect(sections[0]?.id).toBe("genre:Drama");
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Items?userId=${USER}&includeItemTypes=Movie&includeItemTypes=Series&recursive=true&fields=Genres&enableImageTypes=Primary&imageTypeLimit=1&sortBy=Random`,
    ]);
  });

  it("itemQuery fetches the full item for the user", async () => {
    const item = await fresh().query(itemQuery(ctx, SERIES));
    expect(item.Name).toBe("Fixture Film");
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Items/${SERIES}?userId=${USER}`,
    ]);
  });

  it("seasonsQuery and episodesQuery ask for one series, then one season with overviews", async () => {
    await fresh().query(seasonsQuery(ctx, SERIES));
    await fresh().query(episodesQuery(ctx, SERIES, SEASON));
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Shows/${SERIES}/Seasons?userId=${USER}&enableImageTypes=Primary&imageTypeLimit=1`,
      `/Shows/${SERIES}/Episodes?userId=${USER}&seasonId=${SEASON}&fields=Overview&enableImageTypes=Primary&imageTypeLimit=1`,
    ]);
  });

  it("publicUsersQuery and serverInfoQuery call the anonymous endpoints of the given server", async () => {
    const info = await fresh().query(serverInfoQuery(server));
    await fresh().query(publicUsersQuery(server));
    expect(info.ServerName).toBe("jf");
    expect(received).toStrictEqual([
      { url: "/System/Info/Public", auth: null },
      { url: "/Users/Public", auth: null },
    ]);
  });

  it("filmsQuery asks for every movie and orders it by sort name, so The Film B files under F", async () => {
    itemsBody = {
      Items: [
        { Id: "b", Name: "The Film B", SortName: "Film B" },
        { Id: "a", Name: "Film A", SortName: "Film A" },
      ],
    };
    const films = await fresh().query(filmsQuery(ctx));
    expect(films.map((film) => film.Name)).toStrictEqual(["Film A", "The Film B"]);
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Items?userId=${USER}&includeItemTypes=Movie&recursive=true&sortBy=SortName&${LISTED}`,
    ]);
  });

  it("continueWatchingQuery lists resume items first, then the next-up episodes not among them", async () => {
    routes.set("/UserItems/Resume", { Items: [{ Id: "a" }, { Id: "b" }] });
    routes.set("/Shows/NextUp", { Items: [{ Id: "b" }, { Id: "c" }] });
    const items = await fresh().query(continueWatchingQuery(ctx));
    expect(items.map((item) => item.Id)).toStrictEqual(["a", "b", "c"]);
    expect(received.map((request) => request.url).toSorted()).toStrictEqual([
      `/Shows/NextUp?userId=${USER}&limit=24&${LISTED}`,
      `/UserItems/Resume?userId=${USER}&mediaTypes=Video&limit=24&${LISTED}`,
    ]);
  });

  it("showQuery returns the series and its seasons, Specials first and a season without a number last", async () => {
    routes.set(`/Shows/${SERIES}/Seasons`, {
      Items: [
        { Id: "s2", IndexNumber: 2 },
        { Id: "sx" },
        { Id: "s0", IndexNumber: 0 },
        { Id: "s1", IndexNumber: 1 },
      ],
    });
    const { series, seasons } = await fresh().query(showQuery(ctx, SERIES));
    expect(series.Name).toBe("Fixture Film");
    expect(seasons.map((season) => season.IndexNumber ?? null)).toStrictEqual([0, 1, 2, null]);
    expect(received.map((request) => request.url).toSorted()).toStrictEqual([
      `/Items/${SERIES}?userId=${USER}`,
      `/Shows/${SERIES}/Seasons?userId=${USER}&${LISTED}`,
    ]);
  });

  it("ownEpisodes keeps a special out of a regular season and in Specials", () => {
    const special = { Id: "x", ParentIndexNumber: 0, IndexNumber: 1 };
    const pilot = { Id: "y", ParentIndexNumber: 1, IndexNumber: 1 };
    expect(ownEpisodes(1, [special, pilot]).map((episode) => episode.Id)).toStrictEqual(["y"]);
    expect(ownEpisodes(0, [special]).map((episode) => episode.Id)).toStrictEqual(["x"]);
  });

  it("seasonEpisodesQuery asks for one season and drops the specials listed inside it", async () => {
    routes.set(`/Shows/${SERIES}/Episodes`, {
      Items: [
        { Id: "e2", ParentIndexNumber: 1, IndexNumber: 2 },
        { Id: "sp", ParentIndexNumber: 0, IndexNumber: 1 },
        { Id: "e1", ParentIndexNumber: 1, IndexNumber: 1 },
      ],
    });

    const episodes = await fresh().query(
      seasonEpisodesQuery(ctx, SERIES, { id: SEASON, number: 1 })
    );

    expect(episodes.map((episode) => episode.Id)).toStrictEqual(["e1", "e2"]);
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Shows/${SERIES}/Episodes?userId=${USER}&seasonId=${SEASON}&enableImageTypes=Primary&enableImageTypes=Backdrop&enableImageTypes=Logo&enableImageTypes=Thumb&imageTypeLimit=1&fields=Overview&fields=OriginalTitle`,
    ]);
  });

  it("seriesNextUpQuery asks for the series' one next episode, and is null when it has none", async () => {
    await expect(fresh().query(seriesNextUpQuery(ctx, SERIES))).resolves.toBeNull();
    routes.set("/Shows/NextUp", { Items: [{ Id: "n" }] });
    const next = await fresh().query(seriesNextUpQuery(ctx, SERIES));
    expect(next?.Id).toBe("n");
    expect(received[0]?.url).toBe(
      `/Shows/NextUp?userId=${USER}&seriesId=${SERIES}&limit=1&${LISTED}`
    );
  });

  it("searchQuery asks the server for shows, films, episodes and people matching the term", async () => {
    routes.set("/Items#Series", { Items: [{ Id: "show" }] });
    routes.set("/Items#Movie", { Items: [{ Id: "film" }] });
    routes.set("/Items#Episode", { Items: [{ Id: "episode" }] });
    routes.set("/Persons", {
      Items: [{ Id: PERSON, Name: "Person 1", Type: "Person" }],
      TotalRecordCount: 1,
    });
    const found = await fresh().query(searchQuery(ctx, "noir"));
    expect({
      shows: found.shows.map((item) => item.Id),
      films: found.films.map((item) => item.Id),
      episodes: found.episodes.map((item) => item.Id),
      people: found.people,
    }).toStrictEqual({
      shows: ["show"],
      films: ["film"],
      episodes: ["episode"],
      people: [{ id: PERSON, name: "Person 1" }],
    });
    expect(received.map((request) => request.url).toSorted()).toStrictEqual([
      `/Items?userId=${USER}&searchTerm=noir&includeItemTypes=Episode&recursive=true&limit=12&${LISTED}`,
      `/Items?userId=${USER}&searchTerm=noir&includeItemTypes=Movie&recursive=true&limit=24&${LISTED}`,
      `/Items?userId=${USER}&searchTerm=noir&includeItemTypes=Series&recursive=true&limit=24&${LISTED}`,
      `/Persons?userId=${USER}&searchTerm=noir&limit=12`,
    ]);
  });

  it("creditsQuery asks for the shows and films a person is in, by sort name", async () => {
    itemsBody = {
      Items: [
        { Id: "b", Type: "Movie", Name: "The Film B", SortName: "Film B" },
        { Id: "a", Type: "Series", Name: "Show A", SortName: "Show A" },
      ],
    };
    const credits = await fresh().query(creditsQuery(ctx, PERSON));
    expect(credits.map((item) => item.Id)).toStrictEqual(["b", "a"]);
    expect(received.map((request) => request.url)).toStrictEqual([
      `/Items?userId=${USER}&personIds=${PERSON}&includeItemTypes=Series&includeItemTypes=Movie&recursive=true&sortBy=SortName&${LISTED}`,
    ]);
  });

  it("query keys are scoped by server and user, so two users never share a cache entry", () => {
    const other = { ...ctx, userId: UserId.parse("00000000000000000000000000000001") };
    expect(heroQuery(ctx).queryKey).toStrictEqual(["jellyfin", "http://jf.test", USER, "hero"]);
    expect(episodesQuery(other, SERIES, SEASON).queryKey).toStrictEqual([
      "jellyfin",
      "http://jf.test",
      "00000000000000000000000000000001",
      "episodes",
      SERIES,
      SEASON,
    ]);
  });
});
