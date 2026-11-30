import type { ItemId, SearchHits, ServerUrl } from "@harakiri/jellyfin";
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
import { posterRow, searchEpisodeRow } from "../shelf/cards";
import { shelfRowKey, shelfRowOfCard } from "../shelf/keys";
import { NotesLine } from "../shelf/notes";
import { hasCards, RowStack } from "../shelf/rows";
import type { StackLayout, StackRow } from "../shelf/rows";
import { destinationKey, peopleRowId, searchRoute } from "../stage/destinations";
import { useMoveGuard } from "../stage/moves";
import type { MoveRule } from "../stage/moves";
import { useOpenTitle } from "../stage/navigate";
import { focusWhenMounted, useArrival } from "../stage/returns";
import { TitleMark } from "../stage/title-mark";
import { Backdrop, backdropUrl, InkField } from "../stage/wash";
import { focusFirst } from "../ui/focus";
import { EntryField, isRightEdgeKey, Keyboard } from "../ui/keyboard";

export const fieldKey = "a-search-field";
export const keyboardKey = "a-kb";

/** Beside the keyboard, at full strength while nothing in it is focused. */
const searchLayout: StackLayout = { gapRem: 2.5, anchorRem: 0, idle: "in-place", slideMs: 500 };

/** How long typing rests before Jellyfin is asked. */
export const restMs = 250;

/** Search's rows, in the order a result can lead with them: a person's credits, then the results. */
export const rowIds = {
  personShows: "person-shows",
  personFilms: "person-films",
  shows: "found-shows",
  films: "found-films",
  episodes: "found-episodes",
  people: peopleRowId,
} as const;

/** Every row a result can lead with: the keyboard's way into whichever came back. */
const resultRowKeys: readonly string[] = Object.values(rowIds).map(shelfRowKey);

const noResults: SearchResults = { shows: [], films: [], episodes: [], people: [] };

/** The answer to an empty field: nothing, and never asked of the server. */
const noHits: SearchHits = { shows: [], films: [], episodes: [], people: [] };

const creditRows = (
  name: string,
  credits: { readonly shows: readonly Entry[]; readonly films: readonly Entry[] }
): readonly StackRow[] => [
  { id: rowIds.personShows, name: `Shows with ${name}`, entries: credits.shows, preset: posterRow },
  {
    id: rowIds.personFilms,
    name: `Movies with ${name}`,
    entries: credits.films,
    preset: posterRow,
  },
];

const foundRows = (found: SearchResults): readonly StackRow[] => [
  { id: rowIds.shows, name: "Shows", entries: found.shows, preset: posterRow },
  { id: rowIds.films, name: "Movies", entries: found.films, preset: posterRow },
  { id: rowIds.episodes, name: "Episodes", entries: found.episodes, preset: searchEpisodeRow },
  { id: rowIds.people, name: "People", people: found.people },
];

const toResults = (): boolean => focusFirst(...resultRowKeys);

const submit = (): void => {
  toResults();
};

/** Where focus can go on Search: the rows on screen, top to bottom, by id. */
export interface SearchPlace {
  readonly rows: readonly string[];
}

/**
 * The moves the spatial search would get wrong on Search:
 * - Right off the end of a keyboard line reaches the results.
 * - Up from the field or the top row of results is Search, where the owner is, never whichever
 *   destination happens to stand over it.
 * - The last row of results is the foot of the page: Down never wraps back into the keyboard.
 */
export const searchMove: MoveRule<SearchPlace> = (direction, key, { rows }) => {
  const row = shelfRowOfCard(key);

  if (direction === "right" && isRightEdgeKey(keyboardKey, key)) {
    return rows.length === 0 ? null : rows.map(shelfRowKey);
  }

  if (direction === "up" && (key === fieldKey || (row !== null && row === rows[0]))) {
    return [destinationKey("search")];
  }

  return direction === "down" && row !== null && row === rows.at(-1) ? "stay" : null;
};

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

/** What stands in the lit title's place while no title is lit. */
interface Idle {
  readonly heading?: string;
  readonly line: string;
}

const asking: Idle = {
  heading: "Find a title",
  line: "Shows, movies, episodes and people. Original titles count, so a show can be found by its name in its own language.",
};

/** Holds Search's moves while a person's credits load, with no rows on screen. */
const Loading = () => {
  useMoveGuard(searchMove, { rows: [] });

  return (
    <>
      <div aria-hidden="true" className="bg-ink absolute inset-0" />
      <span aria-busy="true" className="sr-only">
        Loading
      </span>
    </>
  );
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
  idle,
  server,
  returnKey,
  onPerson,
  land,
}: PaneProps & {
  readonly rows: readonly StackRow[];
  /** What to say while no title is lit, or null for nothing: the search is still on its way. */
  readonly idle: Idle | null;
  /** Focus the first row as the rows mount: a person was just chosen. */
  readonly land: boolean;
}) => {
  const openTitle = useOpenTitle();

  const [lit, setLit] = useState<{ readonly entry: Entry | null; readonly row: string } | null>(
    null
  );

  const shownRows = useMemo(() => rows.filter(hasCards).map(({ id }) => id), [rows]);

  useMoveGuard(searchMove, { rows: shownRows });

  const first = rows.find(hasCards);
  const fallback = first !== undefined && "entries" in first ? (first.entries[0] ?? null) : null;
  const shown = lit !== null && shownRows.includes(lit.row) ? lit.entry : fallback;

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

  return (
    <>
      <Backdrop url={art === null ? null : backdropUrl(server, art)} />
      <InkField deep />
      <div className="right-safe-x absolute top-[calc(var(--spacing-safe-y)+7rem)] bottom-0 left-[calc(var(--spacing-safe-x)+44rem)] flex flex-col gap-8">
        {shown === null ? (
          <div className="flex h-[12rem] flex-col justify-end gap-3">
            {idle?.heading === undefined ? null : (
              <p className="text-heading m-0 font-[520]">{idle.heading}</p>
            )}
            {idle === null ? null : (
              <p className="text-body text-paper-dim m-0 max-w-[48ch]">{idle.line}</p>
            )}
          </div>
        ) : (
          <section aria-live="polite" className="flex h-[12rem] flex-col justify-end gap-3">
            <TitleMark entry={shown} server={server} size="slim" />
            {shown.kind === "Episode" ? (
              <p className="text-body text-paper m-0 line-clamp-1 font-[540]">{shown.title}</p>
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
              rows={rows}
              activeRow={lit?.row ?? null}
              openAt={returnKey}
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

  const idle = rows.some(hasCards) ? null : { line: `Nothing in the library with ${person.name}.` };

  return <ResultsPane rows={rows} idle={idle} {...pane} />;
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

/**
 * Search: the on-screen keyboard on the left, the results on the right, updated as the owner types.
 * Results are programme rows (Shows, Movies, Episodes, People), each led by its section tab. The
 * location holds what is typed (`q`) and the person whose credits are shown (`person`); both are
 * replaced, never pushed. Back from a person is the stage layout's. The field keeps its own text
 * and writes `q` behind it: the location updates after an async navigation, so a field read from
 * it would build a key typed in the meantime on the old text and lose the one before.
 */
export const Search = () => {
  const ctx = useSignedIn();
  const { q, person } = searchRoute.useSearch();
  const navigate = searchRoute.useNavigate();
  const returnKey = useArrival("search", fieldKey);

  const [text, setText] = useState(q);
  const typed = text.trim();
  const term = useRested(typed);

  const found = useQuery({
    ...searchQuery(ctx, term),
    enabled: term !== "",
    // A cleared field is itself an answer, with nothing in it. The placeholder for the next term
    // is then that empty answer, so a term typed after clearing never shows the one before it.
    initialData: term === "" ? noHits : undefined,
    placeholderData: keepPreviousData,
  });

  const results = typed === "" ? noResults : (found.data ?? noResults);
  const rows = useMemo(() => foundRows(results), [results]);

  // The answer to exactly what is typed is in: typing has rested, and nothing is still on its way.
  const answered =
    typed !== "" &&
    typed === term &&
    found.isSuccess &&
    !found.isPlaceholderData &&
    !found.isFetching;

  let idle: Idle | null = null;

  if (typed === "") {
    idle = asking;
  } else if (answered && !rows.some(hasCards)) {
    idle = { line: `Nothing in the library matches “${typed}”.` };
  }

  // The person just chosen: their credits take focus as they mount.
  const [chosen, setChosen] = useState<ItemId | null>(null);

  const write = useCallback(
    (value: string) => {
      setText(value);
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

  const pane = { server: ctx.server, returnKey, onPerson: choosePerson };

  return (
    <main aria-label="Search" className="absolute inset-0">
      {person === undefined ? (
        <ResultsPane rows={rows} idle={idle} land={false} {...pane} />
      ) : (
        <Suspense fallback={<Loading />}>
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
            value={text}
            masked={false}
            focusKey={fieldKey}
            onChange={write}
            onSubmit={submit}
          />
        </div>
        <div data-dock="keys">
          <Keyboard
            layout="text"
            value={text}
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
