import { describe, expect, it } from "vitest";

import { toEntry } from "../data/entry";
import { initialOf, shortCode } from "./helpers";

const id = (at: number): string => String(at).padStart(32, "0");

const film = (name: string, sortName?: string) =>
  toEntry({ Id: id(1), Name: name, Type: "Movie", SortName: sortName });

describe("shelf helpers", () => {
  it("files a title under the first letter of its sort name, past an accent, and figures under #", () => {
    expect(initialOf(film("The Film", "Film").sortName)).toBe("F");
    expect(initialOf(film("Écran").sortName)).toBe("E");
    expect(initialOf(film("1917 Film").sortName)).toBe("#");
    expect(initialOf(film("").sortName)).toBe("#");
  });

  it("names an episode by its season and number, unpadded", () => {
    const episode = toEntry({
      Id: id(1),
      Name: "Episode 9",
      Type: "Episode",
      SeriesId: id(100),
      SeriesName: "Show 1",
      ParentIndexNumber: 7,
      IndexNumber: 9,
    });

    expect(shortCode(episode)).toBe("S7 E9");
  });
});
