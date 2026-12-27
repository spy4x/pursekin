import {
  ACCOUNT_PATHS,
  BUDGET_PATHS,
  CATEGORY_PATHS,
  GOAL_PATHS,
  GROUP_PATHS,
  NOTE_PATHS,
  OVERVIEW_PATHS,
  RECURRING_PATHS,
  SCREEN_PATHS,
  TAG_PATHS,
  TRANSACTION_PATHS,
} from "@ui/shell/progressive.tsx"
import { generalRows, SHORTCUT_GROUPS, type ShortcutRow } from "@ui/shell/shortcuts.tsx"
import type { PageCommand } from "@ui/shell/search-palette.tsx"
import type { GroupAction } from "@ui/groups/group-editor-screen.tsx"
import { englishText } from "@ui/shell/message.ts"
import type { Translator } from "@spy4x/platform/universal/i18n"

/** What the SPA's shortcuts act on. */
export interface SpaShortcutPorts {
  navigate: (href: string) => void
  openShortcuts: () => void
  openNewNote: () => void
  /** Opens the new transaction; `null` for a viewer, who gets no `t` but keeps `g x`. */
  openNewTransaction: (() => void) | null
  /** Opens the Send feedback dialog, on every signed-in page. */
  openFeedback: () => void
  /** The group whose Activity the rail shows, or `null` while it shows none. */
  activityGroupId: string | null
  /** The overview's own keys while it is open; `null` or left out on every other page. */
  overviewPage?: { openRange(): void; openCustomise(): void } | null
  /**
   * The account page's `u` while an editor has a live asset or liability open; `null` or left out
   * on every other page, where `u` does nothing.
   */
  accountPage?: { openValue(): void } | null
  /**
   * The budgets page's `a` while the month on screen takes assignments from this person, and its
   * `m` while it takes a move; `null` or left out otherwise, where neither key does anything.
   */
  budgetsPage?: { assign?(): void; move?(): void } | null
  /**
   * Whether the benchmark page is open; left out, it is not. Its Run and Copy buttons bind `r` and
   * `c` themselves (`BenchmarkScreen`), so these rows are listed only.
   */
  benchmarkPage?: boolean
  /**
   * Whether the budgets page shows its month stepper; left out, it does not. The stepper binds
   * `[`, `]` and `.` itself (`BudgetsScreen`), so these rows are listed only.
   */
  budgetsMonthKeys?: boolean
  /**
   * Whether the notes example is on (`SPA_NOTES`); left out, it is. Off, no row names notes: no
   * `n`, Undo, `g n` or the New note dialog's keys. `g t` stays, as the tags do.
   */
  notes?: boolean
  /**
   * Whether the selected group's plan lets a note be made; left out, it does. Off (a note cap of
   * 0), there is no `n`, Undo or New note dialog's keys, as the notes list offers none of them.
   */
  newNote?: boolean
}

/**
 * The SPA's keyboard shortcuts, the one list the "Keyboard shortcuts" dialog shows and the frame
 * binds, each described by a key of the `app` catalog. Search's keys, the New note dialog's and Undo's
 * (`useUndoToast`) are bound where they act and listed here, as are the benchmark's `r` and `c`,
 * which its buttons bind while it is open, and the budgets' `[`, `]` and `.`, which its month
 * stepper binds while it shows. `t` is listed and bound only for an editor of the selected group,
 * Activity only while there is a group whose log the person may read, and the overview's `d` and
 * `c` only while it is open. A `g` row names the page it opens (`href`), so the frame shows its
 * keys on that page's entry.
 */
export function spaShortcutRows(ports: SpaShortcutPorts): ShortcutRow[] {
  const { general, goTo, newNote, page } = SHORTCUT_GROUPS
  const go = (keys: string, description: string, href: string): ShortcutRow => ({
    keys,
    description,
    group: goTo,
    run: () => ports.navigate(href),
    href,
  })
  const [show, close] = generalRows(ports.openShortcuts)
  const notes = ports.notes ?? true
  const makesNotes = notes && ports.newNote !== false
  return [
    show,
    { keys: "mod+k", description: `Shortcuts.search`, group: general },
    { keys: "/", description: `Shortcuts.search`, group: general },
    ...(ports.openNewTransaction
      ? [{
        keys: "t",
        description: `Shortcuts.newTransaction`,
        group: general,
        run: ports.openNewTransaction,
      }]
      : []),
    ...(makesNotes
      ? [
        { keys: "n", description: `Shortcuts.newNoteRow`, group: general, run: ports.openNewNote },
        { keys: "mod+z", description: `Shortcuts.undo`, group: general },
      ]
      : []),
    { keys: "f", description: `Shortcuts.feedbackRow`, group: general, run: ports.openFeedback },
    close,
    go("g o", `Frame.overview`, OVERVIEW_PATHS.root),
    go("g x", `Frame.transactions`, TRANSACTION_PATHS.list),
    go("g f", `Frame.accounts`, ACCOUNT_PATHS.list),
    ...(notes ? [go("g n", `Frame.notes`, NOTE_PATHS.list)] : []),
    go("g t", `Frame.tags`, TAG_PATHS.list),
    go("g c", `Frame.categories`, CATEGORY_PATHS.list),
    go("g b", `Frame.budgets`, BUDGET_PATHS.list),
    go("g r", `Frame.recurring`, RECURRING_PATHS.list),
    go("g s", `Frame.goals`, GOAL_PATHS.list),
    ...(ports.activityGroupId === null
      ? []
      : [go("g a", `Frame.activity`, GROUP_PATHS.activity(ports.activityGroupId))]),
    go("g g", `Frame.groups`, SCREEN_PATHS.groups),
    go("g i", `Shortcuts.notifications`, SCREEN_PATHS.notifications),
    go("g p", `Shortcuts.profile`, SCREEN_PATHS.profile),
    ...(ports.overviewPage
      ? [
        {
          keys: "d",
          description: `Shortcuts.dateRange`,
          group: page,
          run: ports.overviewPage.openRange,
        },
        {
          keys: "c",
          description: `Shortcuts.customise`,
          group: page,
          run: ports.overviewPage.openCustomise,
        },
      ]
      : []),
    ...(ports.accountPage
      ? [{
        keys: "u",
        description: `Shortcuts.updateValue`,
        group: page,
        run: ports.accountPage.openValue,
      }]
      : []),
    ...(ports.budgetsPage?.assign
      ? [{
        keys: "a",
        description: `Envelopes.assignMoney`,
        group: page,
        run: ports.budgetsPage.assign,
      }]
      : []),
    ...(ports.budgetsPage?.move
      ? [{
        keys: "m",
        description: `Envelopes.moveMoney`,
        group: page,
        run: ports.budgetsPage.move,
      }]
      : []),
    ...(ports.benchmarkPage
      ? [
        { keys: "r", description: `Shortcuts.runBenchmark`, group: page },
        { keys: "c", description: `Shortcuts.copyResults`, group: page },
      ]
      : []),
    ...(ports.budgetsMonthKeys
      ? [
        { keys: "[", description: `Shortcuts.previousMonth`, group: page },
        { keys: "]", description: `Shortcuts.nextMonth`, group: page },
        { keys: ".", description: `Shortcuts.thisMonth`, group: page },
      ]
      : []),
    ...(makesNotes
      ? [
        { keys: "enter", description: `Shortcuts.addNote`, group: newNote },
        { keys: "mod+enter", description: `Shortcuts.addAndOpen`, group: newNote },
      ]
      : []),
  ]
}

/** The overview's commands in the palette, while the overview is open; labels are `app` keys. */
const OVERVIEW_COMMANDS = [
  { id: "overview-range", label: `Shortcuts.dateRange` },
  { id: "overview-customise", label: `Shortcuts.customise` },
] as const

/** The benchmark page's commands in the palette, while it is open. */
const BENCHMARK_COMMANDS = [
  { id: "benchmark-run", label: `Shortcuts.runBenchmark` },
  { id: "benchmark-copy", label: `Shortcuts.copyResults` },
] as const

/** What the open note page lets the palette do; see {@link NotePageActions}. */
export type NoteAction = "attach" | "duplicate" | "move" | "copyLink" | "delete"

/**
 * The open note page's commands that the palette may run: only those the page offers now are
 * present (a reader gets `copyLink` alone). `delete` opens the page's confirmation, never deletes.
 */
export type NotePageActions = Partial<Record<NoteAction, () => void>>

/**
 * The open tag page's commands: `delete` while its menu's "Delete tag" can be picked. It opens the
 * page's confirmation, never deletes.
 */
export type TagPageActions = Partial<Record<"delete", () => void>>

/**
 * The open group page's commands, as its "More actions" menu offers them to the person now. Both
 * exports download at once, as the menu's do; Transfer, Leave and Delete only open their dialogs.
 */
export type GroupPageActions = Partial<Record<GroupAction, () => void>>

/**
 * The actions of a page's menu (`groupMenuActions`, `tagMenuActions`) that the palette offers: those
 * the menu shows and lets the person pick now, mapped to `null`. A hidden or disabled item is left
 * out, since the palette cannot show the menu's reason line.
 */
export function readyActions<A extends string>(menu: Partial<Record<A, string | null>>): A[] {
  return (Object.keys(menu) as A[]).filter((action) => menu[action] === null)
}

/** One action command of a page: its id, the action it runs, its label key and extra words. */
interface ActionCommand<A extends string> {
  id: string
  action: A
  label: string
  aliases: readonly string[]
}

/**
 * The note page's commands in the palette, in the order listed, each shown only while the page
 * offers its action. Besides its English label, each is found by the words in `aliases`.
 */
const NOTE_COMMANDS: readonly ActionCommand<NoteAction>[] = [
  { id: "note-attach", action: "attach", label: `AppShell.attachFiles`, aliases: [] },
  {
    id: "note-duplicate",
    action: "duplicate",
    label: `AppShell.duplicateNote`,
    aliases: [`copy note`, `clone`, `дублировать`, `копия заметки`],
  },
  {
    id: "note-move",
    action: "move",
    label: `AppShell.moveNote`,
    aliases: [`move to group`, `перенести заметку`, `переместить`],
  },
  {
    id: "note-copy-link",
    action: "copyLink",
    label: `AppShell.copyNoteLink`,
    aliases: [`share link`, `url`, `ссылка`],
  },
  {
    id: "note-delete",
    action: "delete",
    label: `AppShell.deleteNote`,
    aliases: [`remove note`, `trash`, `удалить заметку`],
  },
]

/** The tag page's command in the palette, as {@link NOTE_COMMANDS}. */
const TAG_COMMANDS: readonly ActionCommand<"delete">[] = [
  {
    id: "tag-delete",
    action: "delete",
    label: `AppShell.deleteTag`,
    aliases: [`remove tag`, `trash`, `удалить метку`, `удалить тег`],
  },
]

/** The group page's commands in the palette, in its menu's order, as {@link NOTE_COMMANDS}. */
const GROUP_COMMANDS: readonly ActionCommand<GroupAction>[] = [
  {
    id: "group-transfer",
    action: "transfer",
    label: `AppShell.transferGroup`,
    aliases: [`hand over`, `new owner`, `передать группу`, `передать владение`],
  },
  {
    id: "group-export",
    action: "export",
    label: `AppShell.exportGroup`,
    aliases: [`download`, `backup`, `экспорт`, `скачать группу`],
  },
  {
    id: "group-export-spreadsheets",
    action: "exportSpreadsheets",
    label: `AppShell.exportGroupSpreadsheets`,
    aliases: [`csv`, `excel`, `zip`, `spreadsheet`, `accountant`, `таблицы`],
  },
  {
    id: "group-leave",
    action: "leave",
    label: `AppShell.leaveGroup`,
    aliases: [`quit group`, `exit group`, `покинуть группу`, `уйти из группы`],
  },
  {
    id: "group-delete",
    action: "delete",
    label: `AppShell.deleteGroup`,
    aliases: [`remove group`, `trash`, `удалить группу`],
  },
]

/**
 * What the open budgets page lets the palette do: assign while the month on screen takes
 * assignments from this person (and assign the same as last month when last month has amounts to
 * copy), move money while it takes a move, change the method for an admin or the owner.
 */
export type BudgetsPageActions = Partial<
  Record<"assign" | "assignSame" | "move" | "changeMethod", () => void>
>

/** The budgets page's commands in the palette, as {@link NOTE_COMMANDS}. */
const BUDGETS_COMMANDS: readonly ActionCommand<
  "assign" | "assignSame" | "move" | "changeMethod"
>[] = [
  {
    id: "budgets-assign",
    action: "assign",
    label: `Envelopes.assignMoney`,
    aliases: [`envelope`, `ready to assign`, `распределить`, `конверт`],
  },
  {
    id: "budgets-assign-same",
    action: "assignSame",
    label: `Envelopes.assignSameCommand`,
    aliases: [`copy last month`, `repeat last month`, `как в прошлом месяце`],
  },
  {
    id: "budgets-move",
    action: "move",
    label: `Envelopes.moveMoney`,
    aliases: [`cover overspending`, `between envelopes`, `переложить`, `перекинуть`],
  },
  {
    id: "budgets-method",
    action: "changeMethod",
    label: `BudgetMethod.changeCommand`,
    aliases: [`envelopes`, `monthly limits`, `способ бюджета`, `конверты`],
  },
]

/** The pages whose palette commands each run one of the page's actions; `null` while not open. */
export interface ActionPages {
  noteEditor: NotePageActions | null
  tagEditor?: TagPageActions | null
  groupEditor?: GroupPageActions | null
  budgets?: BudgetsPageActions | null
}

/** Each open action page's commands that it offers now, with the action each runs. */
function offeredCommands(
  open: ActionPages,
): { id: string; label: string; aliases: readonly string[]; run: () => void }[] {
  const offered = <A extends string>(
    commands: readonly ActionCommand<A>[],
    actions: Partial<Record<A, () => void>> | null | undefined,
  ) =>
    commands.flatMap((command) => {
      const run = actions?.[command.action]
      return run ? [{ ...command, run }] : []
    })
  return [
    ...offered(NOTE_COMMANDS, open.noteEditor),
    ...offered(TAG_COMMANDS, open.tagEditor),
    ...offered(GROUP_COMMANDS, open.groupEditor),
    ...offered(BUDGETS_COMMANDS, open.budgets),
  ]
}

/** Runs the open page's action command `id`, if that page offers it now. */
export function runActionCommand(id: string, open: ActionPages): void {
  offeredCommands(open).find((command) => command.id === id)?.run()
}

/**
 * The open page's commands in the palette, if it has any: labelled in the translator's language,
 * found by their English label and their aliases too, and showing the keys of the shortcut row
 * with the same label. On a note, tag or group page, only the commands that page offers now.
 */
export function pageCommands(
  t: Translator<string>,
  open: { overview: boolean; benchmark: boolean } & ActionPages,
  rows: readonly ShortcutRow[],
): PageCommand[] | undefined {
  const actions = offeredCommands(open)
  const commands:
    | readonly { id: string; label: string; aliases?: readonly string[] }[]
    | undefined = open.overview
      ? OVERVIEW_COMMANDS
      : open.benchmark
      ? BENCHMARK_COMMANDS
      : open.noteEditor || open.tagEditor || open.groupEditor || open.budgets
      ? actions
      : undefined
  return commands?.map((command) => ({
    id: command.id,
    label: t.t(command.label),
    aliases: command.aliases,
    englishWords: [englishText(command.label)],
    kbd: rows.find((row) => row.description === command.label)?.keys,
  }))
}
