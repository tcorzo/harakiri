import { createFileRoute } from "@tanstack/react-router";

import { StageLayout } from "../../stage/layout";

export const Route = createFileRoute("/_signedIn/next")({ component: StageLayout });
