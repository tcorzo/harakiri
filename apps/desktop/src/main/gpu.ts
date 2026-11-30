import { getLogger } from "@logtape/logtape";

import { SOFTWARE_COMPOSITING } from "./run-log-lines";

const logger = getLogger(["harakiri", "app"]);

/**
 * The `gpu_compositing` status from `app.getGPUFeatureStatus()` when Chromium does not composite
 * on the GPU, or null when it does. The window shows at once and paints either way, so a GPU
 * process that fell back to software is otherwise silent.
 */
export const softwareCompositing = (status: {
  readonly gpu_compositing?: string;
}): string | null => {
  const compositing = status.gpu_compositing ?? "unknown";

  return compositing.startsWith("enabled") ? null : compositing;
};

/** Warns in the run log when Chromium does not composite on the GPU; `htpc:check` reads it. */
export const logCompositing = (status: { readonly gpu_compositing?: string }): void => {
  const software = softwareCompositing(status);

  if (software !== null) {
    logger.warn(SOFTWARE_COMPOSITING, { status: software });
  }
};
