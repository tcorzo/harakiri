import { describe, expect, it } from "vitest";

import { toEntry } from "../data/entry";
import { initialOf } from "./helpers";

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
});
