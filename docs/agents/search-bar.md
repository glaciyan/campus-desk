# Search bar

The bar is the app's command line. Every user action has a primary way (a
command in the bar) and a secondary way through the UI (buttons, menus, the
Large Task, settings); both call the same `SearchActions` / Workspace
functions. `SearchBar.tsx` only renders; behavior lives in `src/search`.

## Pills and slots

- The query is `Token[]` (`tokens.ts`): text, pills (`command`, `text`,
  `course`, `task`, `date`) and `input`. A pill's identity is its position.
- A command's `params` are filled pills followed by one open `input` slot
  (zero-width space when empty, stripped on read; placeholder/ghost via CSS
  `::after`).
- Only `RichInput` renders/reads tokens; programmatic changes go through its
  `tokens` prop. Every change passes `autoPill` (alias + space → command pill;
  `withSlots` keeps one open slot). Backspace at the end = `backspaceAtEnd`.
- A course pill at index 0 is the pinned course: it limits
  `tasks`/`notes`/`links`/`semesters` in `useSearch`.

## Modes, Enter and Tab

- With a command pill, the `Command` owns the result (preview row, slot
  candidates, `hint`s). Without, each `SearchSource` in `SOURCES` (order =
  group order) returns rows; `verbs` offers commands.
- Enter runs `onSelect` and resolves typed slot text to its top candidate (the
  preview shows exactly that; an empty slot is never guessed). Tab applies the
  highlighted row's `fill`; `ghost` is its completion. The footer names what
  Enter does (`enterLabel`).
- A command whose name is typed in full comes first (`leads`), so Enter acts
  on it: a `runsBare` command (`note`, `notes`) runs, any other becomes its
  pill.
- `note`'s course slot also takes a title (`splitCourse` in `args.ts`): only a
  strong course match, or `@`, reads as a course. `notes` ranks with
  `match.ts` (typos, accents, any order, missing words); its preview marks and
  the editor's jump use the same module (`findHits`, `bestHit`). Plain search
  takes note titles holding every word, typos allowed. Other sources, command
  arguments and import stay on the stricter `score.ts`: Enter acts on their
  top candidate. Dishes match closer still (`mensaQuery.ts`: word starts, or
  a part of a word from 4 letters), so ordinary searches don't list food.

## Layers

Bottom to top: bar, dialogs (`Modal`, Large Task; `lib/layers.ts`),
popovers, expanded island. A dialog puts the bar to sleep (results close,
`inert`, `/` and Ctrl/Cmd+K ignored). Esc and backdrop clicks go to the
topmost layer only (the island folds first; a ringing timer lets them
through). New dialogs call `useDialogLayer()`.

## Adding a command

- Resolve arguments only via `args.ts` / `candidatesFor`.
- One file in `search/commands` with `params` and a `run` using `runSlots`,
  added to `COMMANDS`; English and German aliases.
- App effects go through `SearchActions`, implemented once as `searchActions`
  in `Workspace.tsx` (no new SearchBar props). `calc.ts` stays a parser (no
  eval).
- Update the docs: `sources/help.tsx` + `messages/help.ts` (both languages,
  one short sentence per topic), and the README "Search bar" section.

## Verify

No test runner. Exercise commands with a throwaway `npx tsx` script:
`autoPill([text('task ')])`, type into the `input` token, apply `fill`,
`backspaceAtEnd`, `commandById(id).run(ctx, at)`, `onSelect` with stub
actions. `RichInput` needs a browser check.
