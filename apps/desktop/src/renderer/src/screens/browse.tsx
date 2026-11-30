import { destinationName } from "../stage/destinations";

/** Movies or Shows: what is in progress, then A to Z. A stub until Task 6 builds it. */
export const Browse = ({ kind }: { readonly kind: "movies" | "shows" }) => (
  <main
    aria-label={destinationName[kind]}
    className="px-safe-x absolute inset-0 pt-[calc(var(--spacing-safe-y)+8rem)]"
  >
    <h1 className="text-title text-paper-dim">{destinationName[kind]}</h1>
  </main>
);
