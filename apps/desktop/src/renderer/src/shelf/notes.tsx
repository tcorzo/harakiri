import type { ReactNode } from "react";

import { programmeNotes } from "../data/entry";
import type { Entry, NoteFact } from "../data/entry";
import { CheckCircleMark } from "../ui/glyphs";
import { NoteFactBody, StateMark } from "../ui/marks";

/**
 * The notes as a programme sets them: one line of facts in Dim Paper, spaced rather than
 * boxed. Format logos stay; a fact harakiri changes still leads with its mark.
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
      className={`text-paper-dim m-0 flex flex-wrap items-center gap-x-[1.25em] gap-y-1 text-[1.5rem] leading-[1.3] font-[500] ${
        centred ? "justify-center" : ""
      }`}
    >
      {facts.map((fact) => (
        <span key={fact.text} className="flex items-center gap-[0.45em]">
          {fact.state === undefined ? null : (
            <span title={fact.state} className="flex items-center">
              <StateMark state={fact.state} />
              <span className="sr-only">{fact.state}</span>
            </span>
          )}
          <NoteFactBody fact={fact} />
        </span>
      ))}
      {seen ? (
        <span className="text-paper flex items-center">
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
