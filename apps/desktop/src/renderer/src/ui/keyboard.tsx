import { FocusContext, setFocus, useFocusable } from "@noriginmedia/norigin-spatial-navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { KeyboardReact } from "react-simple-keyboard";
import type { KeyboardLayoutObject, SimpleKeyboard } from "react-simple-keyboard";
import { match, P } from "ts-pattern";

import { focusFirst } from "./focus";

import "./keyboard.css";

type Layout = "address" | "text";

/** Shift lasts one letter; Shift twice is caps lock, and a third time lets go. */
type Layer = "default" | "shift" | "caps" | "numbers" | "symbols";

/**
 * The layouts a phone or a TV sets, in react-simple-keyboard's form: a line is its keys' names
 * apart by spaces, and a name in braces is a function key.
 */
const layouts = {
  text: {
    default: [
      "q w e r t y u i o p",
      "a s d f g h j k l",
      "{shift} z x c v b n m {bksp}",
      "{numbers} , {space} . {enter}",
    ],
    shift: [
      "Q W E R T Y U I O P",
      "A S D F G H J K L",
      "{shift} Z X C V B N M {bksp}",
      "{numbers} , {space} . {enter}",
    ],
    numbers: [
      "1 2 3 4 5 6 7 8 9 0",
      '- / : ; ( ) $ & @ "',
      "{symbols} . , ? ! ' {bksp}",
      "{abc} {space} {enter}",
    ],
    symbols: [
      "[ ] { } # % ^ * + =",
      "_ \\ | ~ < > € £ ¥ •",
      "{numbers123} . , ? ! ' {bksp}",
      "{abc} {space} {enter}",
    ],
  },
  // A server's address: figures first, the separators an address takes, and its common parts whole.
  address: {
    default: [
      "1 2 3 4 5 6 7 8 9 0",
      "q w e r t y u i o p",
      "a s d f g h j k l -",
      "z x c v b n m : / {bksp}",
      "{http} . {port} {local} {enter}",
    ],
  },
} satisfies Record<Layout, KeyboardLayoutObject>;

/** A board's layers, with its submit key or without it. */
const layoutFor = (layout: Layout, submits: boolean): KeyboardLayoutObject =>
  Object.fromEntries(
    Object.entries(layouts[layout]).map(([layer, lines]) => [
      layer,
      submits ? lines : lines.map((line) => line.replace(" {enter}", "")),
    ])
  );

/** The layer react-simple-keyboard draws for a layer: caps lock draws the capitals. */
const drawnLayer = (layer: Layer): Exclude<Layer, "caps"> => (layer === "caps" ? "shift" : layer);

/** Where the board puts focus when it opens: its first letter. */
const home: Record<Layout, readonly [number, number]> = { text: [0, 0], address: [1, 0] };

/** Phosphor's regular and fill weights, the set `glyphs.tsx` draws from. */
const glyphPaths = {
  shift:
    "M229.66 114.34l-96-96a8 8 0 0 0-11.32 0l-96 96A8 8 0 0 0 32 128h40v80a16 16 0 0 0 16 16h80a16 16 0 0 0 16-16v-80h40a8 8 0 0 0 5.66-13.66M176 112a8 8 0 0 0-8 8v88H88v-88a8 8 0 0 0-8-8H51.31L128 35.31L204.69 112Z",
  shifted:
    "M231.39 123.06A8 8 0 0 1 224 128h-40v80a16 16 0 0 1-16 16H88a16 16 0 0 1-16-16v-80H32a8 8 0 0 1-5.66-13.66l96-96a8 8 0 0 1 11.32 0l96 96a8 8 0 0 1 1.73 8.72",
  caps: "M184 216a8 8 0 0 1-8 8H80a8 8 0 0 1 0-16h96a8 8 0 0 1 8 8m45.66-101.66l-96-96a8 8 0 0 0-11.32 0l-96 96A8 8 0 0 0 32 128h40v56a8 8 0 0 0 8 8h96a8 8 0 0 0 8-8v-56h40a8 8 0 0 0 5.66-13.66",
  delete:
    "M216 40H68.53a16.08 16.08 0 0 0-13.72 7.77L9.14 123.88a8 8 0 0 0 0 8.24l45.67 76.11A16.08 16.08 0 0 0 68.53 216H216a16 16 0 0 0 16-16V56a16 16 0 0 0-16-16m0 160H68.53l-43.2-72l43.2-72H216ZM106.34 146.34L124.69 128l-18.35-18.34a8 8 0 0 1 11.32-11.32L136 116.69l18.34-18.35a8 8 0 0 1 11.32 11.32L147.31 128l18.35 18.34a8 8 0 0 1-11.32 11.32L136 139.31l-18.34 18.35a8 8 0 0 1-11.32-11.32",
} as const;

const glyph = (d: string): string =>
  `<svg class="hk-key-glyph" viewBox="0 0 256 256" aria-hidden="true"><path d="${d}"/></svg>`;

const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** What each key shows. react-simple-keyboard sets it as HTML, so the characters HTML reads are escaped. */
const displayOf = (layer: Layer, submitLabel = "") => ({
  "{shift}": glyph(
    match(layer)
      .with("caps", () => glyphPaths.caps)
      .with("shift", () => glyphPaths.shifted)
      .otherwise(() => glyphPaths.shift)
  ),
  "{bksp}": glyph(glyphPaths.delete),
  "{space}": "space",
  "{enter}": escapeHtml(submitLabel),
  "{numbers}": "?123",
  "{numbers123}": "123",
  "{symbols}": "#+=",
  "{abc}": "ABC",
  "{http}": "http://",
  "{port}": ":8096",
  "{local}": ".local",
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
});

/** What each function key is called: the name a screen reader says, and what a test asks for. */
const spokenOf = (layer: Layer, submitLabel = "") => ({
  "{shift}": layer === "caps" ? "Caps lock" : "Shift",
  "{bksp}": "Delete",
  "{space}": "Space",
  "{enter}": submitLabel,
  "{numbers}": "Numbers",
  "{numbers123}": "Numbers",
  "{symbols}": "Symbols",
  "{abc}": "Letters",
  "{http}": "http://",
  "{port}": ":8096",
  "{local}": ".local",
});

/** The text a key adds, for the keys that add text. */
const inserts = new Map([
  ["{space}", " "],
  ["{http}", "http://"],
  ["{port}", ":8096"],
  ["{local}", ".local"],
]);

/** The focus key of the key at `row` and `column` on the board `focusKey` names. */
export const keyCapKey = (focusKey: string, row: number, column: number): string =>
  `${focusKey}-${row}-${column}`;

/** A key's line and column on its board. */
type Place = readonly [row: number, column: number];

/** The place of the focused key among the keys drawn, or null when focus is off the board. */
const focusedPlace = (lines: readonly (readonly HTMLElement[])[]): Place | null => {
  const focused = document.activeElement;

  if (!(focused instanceof HTMLElement)) {
    return null;
  }

  const row = lines.findIndex((line) => line.includes(focused));

  return row === -1 ? null : [row, lines[row]?.indexOf(focused) ?? 0];
};

/** The last column of each line of a board as it is drawn now, by the board's focus key. */
const drawnEnds = new Map<string, readonly number[]>();

const endsOf = (lines: readonly string[]): readonly number[] =>
  lines.map((line) => line.split(" ").length - 1);

/**
 * Whether `key` is the last key of a line on the board `focusKey` names, in the layer it shows: Right
 * from there leaves the board, for whatever stands beside it.
 */
export const isRightEdgeKey = (focusKey: string, key: string | null): boolean => {
  const ends = drawnEnds.get(focusKey) ?? endsOf(layoutFor("text", false).default ?? []);

  return ends.some((end, row) => key === keyCapKey(focusKey, row, end));
};

/**
 * One key's place in the spatial navigation. react-simple-keyboard draws its keys outside React, so
 * each drawn key is handed to norigin here, before norigin's own effect registers it.
 */
const KeyFocus = ({
  node,
  focusKey,
  handlers,
}: {
  readonly node: HTMLElement;
  readonly focusKey: string;
  readonly handlers: RefObject<{ readonly typed: (event: KeyboardEvent) => void }>;
}) => {
  const { ref } = useFocusable<object, HTMLElement>({ focusKey });

  useLayoutEffect(() => {
    ref.current = node;
  }, [ref, node]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      handlers.current.typed(event);
    };

    node.addEventListener("keydown", onKeyDown);

    return () => {
      node.removeEventListener("keydown", onKeyDown);
    };
  }, [node, handlers]);

  return null;
};

/** The keys as drawn, line by line, and which drawing they belong to. */
interface Drawn {
  readonly pass: number;
  readonly lines: readonly (readonly HTMLElement[])[];
}

const keysOf = (keyboard: SimpleKeyboard): HTMLElement[][] =>
  [...keyboard.keyboardRowsDOM.querySelectorAll(".hg-row")].map((line) => [
    ...line.querySelectorAll<HTMLElement>(".hg-button"),
  ]);

export interface KeyboardProps {
  readonly layout: Layout;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /**
   * The key that finishes the step (Connect, Sign in). Search sets none: Right from a line's end
   * goes into the results, and Enter in the field does too.
   */
  readonly submit?: { readonly label: string; readonly onPress: () => void };
  readonly focusKey: string;
  /** Put focus on the board's first letter as soon as its keys are drawn. */
  readonly focusOnMount?: boolean;
}

/**
 * A d-pad keyboard, so an owner with only a gamepad can type an address or a password. A physical
 * keyboard types into the field above it instead. react-simple-keyboard lays the keys out and draws
 * the layers; harakiri owns the text, the focus and the look (`keyboard.css`).
 */
export const Keyboard = ({
  layout,
  value,
  onChange,
  submit,
  focusKey,
  focusOnMount = false,
}: KeyboardProps) => {
  const [layer, setLayer] = useState<Layer>("default");
  const [drawn, setDrawn] = useState<Drawn>({ pass: 0, lines: [] });
  // What the next press types into, and on which layer. Two presses can land before React draws
  // the first, so a press reads and writes these rather than the render it was made in.
  const latest = useRef({ value, layer });
  // Where focus stood when a layer key redrew the board: focus goes back to that place.
  const held = useRef<Place | null>(null);
  const opened = useRef(false);

  useLayoutEffect(() => {
    latest.current = { value, layer };
  }, [value, layer]);

  const { ref, focusKey: context } = useFocusable<object, HTMLFieldSetElement>({
    focusKey,
    // Without listed directions norigin holds every edge and the board traps focus. Up must reach
    // the field (and a physical keyboard with it) and left the servers found; nothing lies right of
    // or below the board, so only those edges hold.
    isFocusBoundary: true,
    focusBoundaryDirections: ["right", "down"],
    saveLastFocusedChild: true,
    // A layer key redraws every key, and norigin, seeing the focused one go, would focus the board
    // a moment later and land wherever it likes. The board puts focus back on the place itself.
    autoRestoreFocus: false,
  });

  useEffect(() => {
    if (drawn.lines.length === 0) {
      return;
    }

    drawnEnds.set(
      focusKey,
      drawn.lines.map((line) => line.length - 1)
    );

    if (held.current !== null) {
      // The redrawn key has the focus key the old one had, which norigin takes as focus already
      // there, so the new button is focused here; a shorter line gives its last key.
      const [row, column] = held.current;
      const line = drawn.lines[row] ?? [];
      const at = Math.min(column, line.length - 1);
      held.current = null;
      void setFocus(keyCapKey(focusKey, row, at));
      line[at]?.focus();
    } else if (focusOnMount && !opened.current) {
      opened.current = true;
      focusFirst(keyCapKey(focusKey, ...home[layout]));
    }
  }, [drawn, focusKey, focusOnMount, layout]);

  useEffect(
    () => () => {
      drawnEnds.delete(focusKey);
    },
    [focusKey]
  );

  const write = (next: string): void => {
    latest.current = { ...latest.current, value: next };
    onChange(next);
  };

  const redraw = (to: Layer): void => {
    if (to === latest.current.layer) {
      return;
    }

    const place = focusedPlace(drawn.lines);
    held.current = place;

    // norigin refocuses its own key when a key of that name registers again, so it must hold this
    // place before the redraw, even when focus reached the key without it (a pointer, say).
    if (place !== null) {
      void setFocus(keyCapKey(focusKey, ...place));
    }

    latest.current = { ...latest.current, layer: to };
    setLayer(to);
  };

  const press = (button: string): void => {
    const { value: text, layer: on } = latest.current;

    match(button)
      .with("{bksp}", () => {
        write(text.slice(0, -1));
      })
      .with("{enter}", () => {
        submit?.onPress();
      })
      .with("{shift}", () => {
        redraw(
          match(on)
            .with("default", () => "shift" as const)
            .with("shift", () => "caps" as const)
            .otherwise(() => "default" as const)
        );
      })
      .with(P.union("{numbers}", "{numbers123}"), () => {
        redraw("numbers");
      })
      .with("{symbols}", () => {
        redraw("symbols");
      })
      .with("{abc}", () => {
        redraw("default");
      })
      .otherwise((key) => {
        write(text + (inserts.get(key) ?? key));

        if (on === "shift") {
          redraw("default");
        }
      });
  };

  // A physical keyboard used while a key has focus still types: Backspace deletes rather than
  // leaving the step, and a character is added rather than lost. Stopping it here keeps it from the
  // input hub on the window, which would read Backspace as Back. Space is left to the hub: there,
  // as everywhere else, it is Select, and presses the focused key.
  const typed = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const text = latest.current.value;

    if (event.key === "Backspace") {
      write(text.slice(0, -1));
    } else if (event.key.length === 1 && event.key !== " ") {
      write(text + event.key);
    } else {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
  };

  // The keys and react-simple-keyboard call through this, so they always reach this render's props.
  const handlers = useRef({ press, typed });

  useLayoutEffect(() => {
    handlers.current = { press, typed };
  });

  const spoken = spokenOf(layer, submit?.label);

  return (
    <FocusContext.Provider value={context}>
      <fieldset ref={ref} aria-label="On-screen keyboard" className="m-0 min-w-0 border-0 p-0">
        <KeyboardReact
          theme={`hk-board hk-board-${layout}`}
          layout={layoutFor(layout, submit !== undefined)}
          layoutName={drawnLayer(layer)}
          display={displayOf(layer, submit?.label)}
          useButtonTag
          // The input hub presses Select with a click, so a key answers clicks, not pointer downs.
          useMouseEvents
          disableButtonHold
          buttonTheme={[{ class: "hairline", buttons: "{enter}" }]}
          buttonAttributes={[
            // A board with no submit key names none: an empty label is refused with a warning.
            ...Object.entries(spoken)
              .filter(([, name]) => name !== "")
              .map(([button, name]) => ({
                attribute: "aria-label",
                value: name,
                buttons: button,
              })),
            {
              attribute: "aria-pressed",
              value: String(layer === "shift" || layer === "caps"),
              buttons: "{shift}",
            },
          ]}
          onKeyPress={(button: string) => {
            handlers.current.press(button);
          }}
          onRender={(keyboard: SimpleKeyboard) => {
            setDrawn((last) => ({ pass: last.pass + 1, lines: keysOf(keyboard) }));
          }}
        />
        {drawn.lines.flatMap((line, row) =>
          line.map((node, column) => (
            <KeyFocus
              key={`${drawn.pass}-${row}-${column}`}
              node={node}
              focusKey={keyCapKey(focusKey, row, column)}
              handlers={handlers}
            />
          ))
        )}
      </fieldset>
    </FocusContext.Provider>
  );
};

/** The text field the keyboard writes into; a physical keyboard types here directly. */
export const EntryField = ({
  label,
  value,
  masked,
  focusKey,
  onChange,
  onSubmit,
}: {
  readonly label: string;
  readonly value: string;
  readonly masked: boolean;
  readonly focusKey: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
}) => {
  const { ref } = useFocusable<object, HTMLInputElement>({ focusKey });

  return (
    <label className="flex flex-col gap-2">
      <span className="text-caption text-paper-dim stretch-condensed font-[600] tracking-[0.12em] uppercase">
        {label}
      </span>
      <input
        ref={ref}
        type={masked ? "password" : "text"}
        value={value}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") {
            return;
          }

          // The field owns this Enter: the hub must not also read it as Select, or it presses
          // whatever the next step focuses (its first key) in the same keystroke.
          event.preventDefault();
          event.stopPropagation();
          onSubmit();
        }}
        className="focus-mark border-paper-faint text-title text-paper stretch-semicondensed focus-visible:border-paper focus-visible:bg-ink-raised h-[5rem] w-full border-0 border-b-2 bg-transparent font-[640] focus-visible:transform-none"
      />
    </label>
  );
};
