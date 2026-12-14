import { describe, expect, it } from "vitest";

const sources = import.meta.glob<string>(
  ["./**/*.tsx", "../shelf/**/*.tsx", "../screens/**/*.tsx"],
  { eager: true, import: "default", query: "?raw" }
);

// A title is its logo image; its name in type stands in only where the library has no logo.
// TitleMark (title-mark.tsx) is the one place that chooses, so no other stage, shelf or screen
// file may set a title in display type.
describe("titles", () => {
  it("lets only TitleMark set a title in type", () => {
    const setters = Object.keys(sources)
      .filter((file) => sources[file]?.includes("stage-display") === true)
      .toSorted();

    expect(setters).toStrictEqual(["./title-mark.tsx"]);
  });
});
