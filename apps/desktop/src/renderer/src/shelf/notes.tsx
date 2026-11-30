import type { ReactNode } from "react";

import { programmeNotes } from "../data/entry";
import type { Entry, NoteFact } from "../data/entry";
import { CheckCircleMark } from "../ui/glyphs";
import { NoteFactBody, StateMark } from "../ui/marks";

/**
 * The notes as a programme sets them: one line of facts in Dim Paper, spaced rather than
 * boxed. Format logos stay; a fact harakiri changes still leads with its mark. Every mark stands on
 * the type's baseline at its cap height, so it lines up with the figures beside it: the state square
 * exactly, the round seen tick a little over, as round letters overshoot.
 */
export const NotesLine = ({
  facts,
  seen = false,
  centred = false,
}: {
  readonly facts: readonly NoteFact[];
  readonly seen?: boolean;
  readonly centred?: boolean;
}) =>
  facts.length === 0 && !seen ? null : (
    <p
      className={`text-paper-dim m-0 flex flex-wrap items-baseline gap-x-[1.25em] gap-y-1 text-[1.5rem] leading-[1.3] font-[500] ${
        centred ? "justify-center" : ""
      }`}
    >
      {facts.map((fact) => (
        <span key={fact.text} className="flex items-baseline gap-[0.45em]">
          {fact.state === undefined ? null : (
            <span title={fact.state} className="flex items-baseline [&>svg]:size-[1cap]">
              <StateMark state={fact.state} />
              <span className="sr-only">{fact.state}</span>
            </span>
          )}
          <NoteFactBody fact={fact} />
        </span>
      ))}
      {seen ? (
        <span className="text-paper flex items-baseline [&>svg]:h-[1.2cap] [&>svg]:translate-y-[0.1cap]">
          <CheckCircleMark />
          <span className="sr-only">Seen</span>
        </span>
      ) : null}
    </p>
  );

/** A title's notes, and an episode's own name above them when the title is an episode. */
export const EntryLine = ({
  entry,
  centred = false,
  children,
}: {
  readonly entry: Entry;
  readonly centred?: boolean;
  readonly children?: ReactNode;
}) => (
  <div className={`flex flex-col gap-3 ${centred ? "items-center" : ""}`}>
    {entry.kind === "Episode" ? (
      <p className="text-body text-paper m-0 font-[540]">{entry.title}</p>
    ) : null}
    <NotesLine facts={programmeNotes(entry)} seen={entry.played} centred={centred} />
    {children}
  </div>
);
