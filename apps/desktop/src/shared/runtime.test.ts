import { describe, expect, it } from "vitest";

import { runtimeText } from "./runtime";

describe(runtimeText, () => {
  it.each([
    { minutes: 1, text: "1 min" },
    { minutes: 45, text: "45 min" },
    { minutes: 60, text: "1 h" },
    { minutes: 120, text: "2 h" },
    { minutes: 125, text: "2 h 5 min" },
    { minutes: 130, text: "2 h 10 min" },
  ])("$minutes minutes read as $text", ({ minutes, text }) => {
    expect(runtimeText(minutes)).toBe(text);
  });
});
