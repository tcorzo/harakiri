// @vitest-environment node
import { configure, reset as resetLogging } from "@logtape/logtape";
import type { LogRecord } from "@logtape/logtape";
import { describe, expect, it } from "vitest";

import { logCompositing, softwareCompositing } from "./gpu";

describe(softwareCompositing, () => {
  it("says nothing while Chromium composites on the GPU", () => {
    for (const status of ["enabled", "enabled_on", "enabled_force", "enabled_force_on"]) {
      expect(softwareCompositing({ gpu_compositing: status })).toBeNull();
    }
  });

  it("returns the status when compositing fell back to software or is off", () => {
    expect(softwareCompositing({ gpu_compositing: "disabled_software" })).toBe("disabled_software");
    expect(softwareCompositing({ gpu_compositing: "unavailable_software" })).toBe(
      "unavailable_software"
    );
    expect(softwareCompositing({ gpu_compositing: "disabled_off" })).toBe("disabled_off");
  });

  it("returns a missing status as unknown", () => {
    expect(softwareCompositing({})).toBe("unknown");
  });
});

describe(logCompositing, () => {
  it("warns in the run log, in the words htpc:check reads, only when compositing is in software", async () => {
    const records: LogRecord[] = [];
    await configure({
      reset: true,
      sinks: {
        memory: (record) => {
          records.push(record);
        },
      },
      loggers: [
        { category: ["harakiri"], lowestLevel: "debug", sinks: ["memory"] },
        { category: ["logtape", "meta"], sinks: [] },
      ],
    });

    try {
      logCompositing({ gpu_compositing: "enabled" });
      logCompositing({ gpu_compositing: "disabled_software" });

      expect(
        records.map((record) => [record.category.join("·"), record.level, record.message.join("")])
      ).toStrictEqual([
        [
          "harakiri·app",
          "warning",
          "Chromium composites in software (gpu_compositing disabled_software): the UI may stutter",
        ],
      ]);
    } finally {
      await resetLogging();
    }
  });
});
