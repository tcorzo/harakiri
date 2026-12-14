import type { ItemId, ServerUrl } from "@harakiri/jellyfin";
import { doesFocusableExist, getCurrentFocusKey } from "@noriginmedia/norigin-spatial-navigation";
import {
  keepPreviousData,
  usePrefetchQuery,
  useQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";

import type { Entry } from "../data/entry";
import { programmeNotes } from "../data/entry";
import { creditsQuery, searchQuery, titleQuery } from "../data/queries";
import type { Person, SearchResults } from "../data/queries";
import { useSignedIn } from "../data/session";
import { useNavigationGuard } from "../input/handlers";
import { posterRow, searchEpisodeRow } from "../shelf/cards";
import { isShelfCardKey, shelfCardKey, shelfRowKey } from "../shelf/keys";
import { NotesLine } from "../shelf/notes";
import { RowStack } from "../shelf/rows";
import type { StackLayout, StackRow } from "../shelf/rows";
import { destinationKey, peopleRowId, searchRoute } from "../stage/destinations";
import { useOpenTitle } from "../stage/navigate";
import { focusWhenMounted, useArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { focusFirst } from "../ui/focus";
import { EntryField, Keyboard } from "../ui/keyboard";

const fieldKey = "a-search-field";
const keyboardKey = "a-kb";

/** Beside the keyboard, at full strength while nothing in it is focused. */
const searchLayout: StackLayout = { gapRem: 2.5, anchorRem: 0, idle: "in-place", slideMs: 500 };

/** How long typing rests before Jellyfin is asked. */
const restMs = 250;

const noResults: SearchResults = { shows: [], films: [], episodes: [], people: [] };

const filled = (rows: readonly StackRow[]): readonly StackRow[] =>
  rows.filter((row) => ("people" in row ? row.people.length : row.entries.length) > 0);

const creditRows = (
  name: string,
  credits: { readonly shows: readonly Entry[]; readonly films: readonly Entry[] }
): readonly StackRow[] =>
  filled([
    { id: "person-shows", name: `Shows with ${name}`, entries: credits.shows, preset: posterRow },
    { id: "person-films", name: `Movies with ${name}`, entries: credits.films, preset: posterRow },
  ]);

const foundRows = (found: SearchResults): readonly StackRow[] =>
  filled([
    { id: "found-shows", name: "Shows", entries: found.shows, preset: posterRow },
    { id: "found-films", name: "Movies", entries: found.films, preset: posterRow },
    { id: "found-episodes", name: "Episodes", entries: found.episodes, preset: searchEpisodeRow },
    { id: peopleRowId, name: "People", people: found.people },
  ]);

/** Every row a result can lead with, in order: the keyboard's way into whichever came back. */
const resultRowKeys: readonly string[] = [
  "person-shows",
  "person-films",
  "found-shows",
  "found-films",
  "found-episodes",
  peopleRowId,
].map(shelfRowKey);

const toResults = (): boolean => focusFirst(...resultRowKeys);

const submit = (): void => {
  toResults();
};

/** The row a card key sits in: `a-card|<row>|<id>`. */
const inRow = (key: string, rowKey: string | undefined): boolean =>
  rowKey !== undefined && isShelfCardKey(key) && shelfRowKey(key.split("|")[1] ?? "") === rowKey;

/** The last key of each keyboard line: Right from there leaves the board for the results. */
const isRightEdge = (key: string): boolean => {
  const at = /^a-kb-(?<r>\d+)-(?<c>\d+)$/u.exec(key)?.groups;

  if (at === undefined) {
    return false;
  }

  return (at.r === "4" && at.c === "4") || at.c === "9";
};

/** The rows, with the one that holds the card Search was left on mounted scrolled to it. */
const withReturn = (rows: readonly StackRow[], key: string | undefined): readonly StackRow[] =>
  key === undefined
    ? rows
    : rows.map((row) => {
        if ("people" in row) {
          return row;
        }

        const at = row.entries.findIndex((entry) => shelfCardKey(row.id, entry.id) === key);

        return at === -1 ? row : { ...row, startIndex: at };
      });

/** `value` once it has stopped changing for `restMs`. */
const useRested = (value: string): string => {
  const [rested, setRested] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setRested(value);
    }, restMs);

    return () => {
      clearTimeout(timer);
    };
  }, [value]);

  return rested;
};

/** The line in the lit title's place while no title is lit. */
const hintOf = (asking: boolean, rows: readonly StackRow[], trimmed: string): string | null => {
  if (asking) {
    return "Shows, movies, episodes and people. Original titles count, so a show can be found by its name at home.";
  }

  return rows.length === 0 ? `Nothing in the library starts with “${trimmed}”.` : null;
};

interface PaneProps {
  readonly server: ServerUrl;
  /** The card Search was left on, read as it mounted. */
  readonly returnKey: string | undefined;
  readonly onPerson: (person: Person) => void;
}

/**
 * The right half of Search, and the backdrop behind the whole screen: the lit title, its notes, and
 * the result rows under them.
 */
const ResultsPane = ({
  rows,
  query,
  person,
  server,
  returnKey,
  onPerson,
  land,
}: PaneProps & {
  readonly rows: readonly StackRow[];
  readonly query: string;
  readonly person: Person | null;
  /** Focus the first row as the rows mount: a person was just chosen. */
  readonly land: boolean;
}) => {
  const openTitle = useOpenTitle();

  const [lit, setLit] = useState<{ readonly entry: Entry | null; readonly row: string } | null>(
    null
  );

  const active = lit === null ? -1 : rows.findIndex((row) => row.id === lit.row);
  const [first] = rows;
  const fallback = first !== undefined && "entries" in first ? (first.entries[0] ?? null) : null;
  const shown = lit === null || active === -1 ? fallback : lit.entry;
  const stacked = useMemo(() => withReturn(rows, returnKey), [rows, returnKey]);

  const onFocusEntry = useCallback((entry: Entry, row: string) => {
    setLit({ entry, row });
  }, []);

  const onFocusPerson = useCallback((row: string) => {
    setLit({ entry: null, row });
  }, []);

  const onPressEntry = useCallback(
    (entry: Entry) => {
      openTitle(entry);
    },
    [openTitle]
  );

  useEffect(() => (land ? focusWhenMounted(resultRowKeys) : undefined), [land]);

  const art = shown?.backdrop ?? null;
  const trimmed = query.trim();
  const asking = person === null && trimmed === "";

  return (
    <>
      <Backdrop url={art === null ? null : backdropUrl(server, art)} />
      <InkField deep />
      <div className="right-safe-x absolute top-[calc(var(--spacing-safe-y)+7rem)] bottom-0 left-[calc(var(--spacing-safe-x)+44rem)] flex flex-col gap-8">
        {shown === null ? (
          <div className="flex h-[12rem] flex-col justify-end gap-3">
            {asking ? (
              <p className="text-heading stretch-wide m-0 font-[520]">Find a title</p>
            ) : null}
            <p className="text-body text-paper-dim m-0 max-w-[48ch]">
              {hintOf(asking, rows, trimmed)}
            </p>
          </div>
        ) : (
          <section aria-live="polite" className="flex h-[12rem] flex-col justify-end gap-3">
            <TitleMark entry={shown} server={server} size="slim" />
            {shown.kind === "Episode" ? (
              <p className="text-body text-paper stretch-semicondensed m-0 line-clamp-1 font-[540]">
                {shown.title}
              </p>
            ) : null}
            <NotesLine
              facts={[
                ...(shown.originalTitle === null ? [] : [{ text: shown.originalTitle }]),
                ...programmeNotes(shown),
              ]}
              seen={shown.played}
            />
          </section>
        )}
        <div
          className="-mr-[var(--spacing-safe-x)] -ml-6 min-h-0 flex-1 overflow-hidden pl-6"
          style={{ maskImage: "linear-gradient(to bottom, transparent 0, black 1.5rem)" }}
        >
          <div className="pt-4">
            <RowStack
              rows={stacked}
              active={active}
              layout={searchLayout}
              server={server}
              onFocusEntry={onFocusEntry}
              onPressEntry={onPressEntry}
              onFocusPerson={onFocusPerson}
              onPressPerson={onPerson}
            />
          </div>
        </div>
      </div>
    </>
  );
};

/** A person's films and shows, in place of the results. */
const CreditsPane = ({
  person,
  ...pane
}: PaneProps & { readonly person: Person; readonly land: boolean }) => {
  const ctx = useSignedIn();
  const { data: credits } = useSuspenseQuery(creditsQuery(ctx, person.id));
  const rows = useMemo(() => creditRows(person.name, credits), [person.name, credits]);

  return <ResultsPane rows={rows} query="" person={person} {...pane} />;
};

/** A person the results do not hold, after a reload: their name is asked of the server. */
const NamedCreditsPane = ({
  id,
  ...pane
}: PaneProps & { readonly id: ItemId; readonly land: boolean }) => {
  const ctx = useSignedIn();
  const { data } = useSuspenseQuery(titleQuery(ctx, id));

  return <CreditsPane person={{ id, name: data.entry.title }} {...pane} />;
};

/** The credits of `id`, asked at once, named by the results when they hold the person. */
const PersonPane = ({
  id,
  known,
  ...pane
}: PaneProps & {
  readonly id: ItemId;
  readonly known: Person | undefined;
  readonly land: boolean;
}) => {
  const ctx = useSignedIn();

  // Asked beside the name, not after it.
  usePrefetchQuery(creditsQuery(ctx, id));

  return known === undefined ? (
    <NamedCreditsPane id={id} {...pane} />
  ) : (
    <CreditsPane person={known} {...pane} />
  );
};

const loading = (
  <>
    <div aria-hidden="true" className="bg-ink absolute inset-0" />
    <span aria-busy="true" className="sr-only">
      Loading
    </span>
  </>
);

/**
 * Search: the on-screen keyboard on the left, the results on the right, updated as the owner types.
 * Results are programme rows (Shows, Movies, Episodes, People), each led by its section tab. The
 * location holds what is typed (`q`) and the person whose credits are shown (`person`); both are
 * replaced, never pushed. Back from a person is the stage layout's.
 */
export const Search = () => {
  const ctx = useSignedIn();
  const { q, person } = searchRoute.useSearch();
  const navigate = searchRoute.useNavigate();
  const returnKey = useArrival("search", fieldKey);

  const term = useRested(q.trim());

  const found = useQuery({
    ...searchQuery(ctx, term),
    enabled: term !== "",
    placeholderData: keepPreviousData,
  });

  const results = q.trim() === "" ? noResults : (found.data ?? noResults);
  const rows = useMemo(() => foundRows(results), [results]);

  // The person just chosen: their credits take focus as they mount.
  const [chosen, setChosen] = useState<ItemId | null>(null);

  const write = useCallback(
    (value: string) => {
      setChosen(null);
      void navigate({ search: (s) => ({ ...s, q: value, person: undefined }), replace: true });
    },
    [navigate]
  );

  const choosePerson = useCallback(
    (picked: Person) => {
      setChosen(picked.id);
      void navigate({ search: (s) => ({ ...s, person: picked.id }), replace: true });
    },
    [navigate]
  );

  useNavigationGuard((direction) => {
    const key = getCurrentFocusKey();

    if (direction === "right" && isRightEdge(key)) {
      return toResults();
    }

    // Up from the field or the top row of results is Search, where the owner is, never whichever
    // destination happens to stand over it.
    const topRow = resultRowKeys.find((row) => doesFocusableExist(row));

    if (direction === "up" && (key === fieldKey || inRow(key, topRow))) {
      return focusFirst(destinationKey("search"));
    }

    // The last row of results is the foot of the page: down never wraps back into the keyboard.
    const bottomRow = resultRowKeys.findLast((row) => doesFocusableExist(row));

    return direction === "down" && inRow(key, bottomRow);
  });

  const pane = { server: ctx.server, returnKey, onPerson: choosePerson };

  return (
    <main aria-label="Search" className="absolute inset-0">
      {person === undefined ? (
        <ResultsPane rows={rows} query={q} person={null} land={false} {...pane} />
      ) : (
        <Suspense fallback={loading}>
          <PersonPane
            id={person}
            known={results.people.find((hit) => hit.id === person)}
            land={chosen === person}
            {...pane}
          />
        </Suspense>
      )}
      <div className="left-safe-x bottom-safe-y absolute top-[calc(var(--spacing-safe-y)+7rem)] flex w-[40rem] flex-col justify-end gap-8">
        <div className="af-field">
          <EntryField
            label="Title, episode or name"
            value={q}
            masked={false}
            focusKey={fieldKey}
            onChange={write}
            onSubmit={submit}
          />
        </div>
        <div data-dock="keys">
          <Keyboard
            layout="text"
            value={q}
            onChange={write}
            onSubmit={submit}
            submitLabel="Results"
            focusKey={keyboardKey}
          />
        </div>
      </div>
    </main>
  );
};
