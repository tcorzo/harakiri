import "@fontsource-variable/archivo/standard.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createHashHistory, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { createAppRouter } from "./router";
import { startSpatialNavigation } from "./ui/spatial";

import "./styles.css";

// A plain browser tab on the dev server has no preload; production builds drop this branch and the chunk.
if (import.meta.env.DEV && !("harakiri" in window)) {
  const { installBrowserBridge } = await import("./dev/browser-bridge");
  installBrowserBridge();
}

startSpatialNavigation();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

// The app is loaded from file:// in production, where path-based history has nothing to resolve against.
const router = createAppRouter(createHashHistory(), queryClient);

const root = document.querySelector("#root");

if (root === null) {
  throw new Error("index.html is missing #root");
}

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
);
