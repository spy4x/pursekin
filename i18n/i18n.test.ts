/// <reference lib="deno.ns" />
/**
 * Holds every catalog to its English source (#216): a missing, extra, empty, stale or malformed
 * translation fails with a message that ends in the command that fixes it, and an English key no
 * code names fails too. The failure list is the translator's work list (`TRANSLATING.md`).
 */
import { expect } from "@std/expect"
import { walk } from "@std/fs/walk"
import { checkCatalogs, findUnusedKeys } from "@spy4x/platform/universal/i18n"
import { LANGUAGES } from "@domain/identity"
import { accountPortable } from "@server/accounts/account-portable.ts"
import { budgetPortable } from "@server/budgets/budget-portable.ts"
import { categoryPortable } from "@server/categories/category-portable.ts"
import { goalPortable } from "@server/goals/goal-portable.ts"
import { transactionPortable } from "@server/transactions/transaction-portable.ts"
import { transferPortable } from "@server/transfers/transfer-portable.ts"
import { importCatalog, NAMESPACES, readCatalogs } from "./stamp.ts"
import { SKIPPED_PATHS } from "../infra/scripts/skipped-paths.ts"

const root = new URL(`../`, import.meta.url)

/** Every non-test source file of the apps and the libraries, where a key is named. */
async function sourceTexts(): Promise<string[]> {
  const texts: string[] = []
  for (const folder of [`apps`, `libs`]) {
    for await (
      const entry of walk(new URL(folder, root), {
        exts: [`.ts`, `.tsx`],
        includeDirs: false,
        skip: [...SKIPPED_PATHS, /\.test\.tsx?$/],
      })
    ) texts.push(await Deno.readTextFile(entry.path))
  }
  // An empty walk would find every key unused, and a wrong root would pass nothing: require both.
  if (texts.length < 100) throw new Error(`The walk of apps and libs found ${texts.length} files.`)
  return texts
}

for (const namespace of NAMESPACES) {
  const dir = new URL(`${namespace}/`, import.meta.url)

  Deno.test(`i18n ${namespace}: every language translates every English key, in step with its lock`, async () => {
    const { source, languages } = await readCatalogs(dir)
    const locks: Record<string, string> = {}
    for (const language of Object.keys(languages)) {
      locks[language] = await Deno.readTextFile(new URL(`${language}.lock`, dir)).catch(() => ``)
    }
    const problems = await checkCatalogs({ source, languages, locks })
    expect(problems.map((problem) => problem.message)).toEqual([])
  })

  Deno.test(`i18n ${namespace}: ships exactly the languages the apps offer`, async () => {
    const { languages } = await readCatalogs(dir)
    expect([`en`, ...Object.keys(languages)].sort()).toEqual([...LANGUAGES].sort())
  })
}

// A Russian date ends with «г.» ("13 ноября 2026 г."), so a full stop after it shows "г..". The
// mails drop the second stop in code (`oneStop`, libs/server/mail); the screens cannot, so their
// Russian never puts one after a date.
Deno.test(`i18n ru: no screen puts a full stop right after a date`, async () => {
  const doubled: string[] = []
  for (const namespace of NAMESPACES.filter((name) => name !== `mail`)) {
    const { languages } = await readCatalogs(new URL(`${namespace}/`, import.meta.url))
    const catalog = languages.ru
    if (!catalog) throw new Error(`i18n/${namespace} has no ru catalog.`)
    for (const [key, message] of Object.entries(catalog)) {
      const text = typeof message === `string` ? message : Object.values(message).join(`\n`)
      if (/\{(date|day|updated)\}(<\/\w+>)?\./.test(text)) doubled.push(`${namespace}: ${key}`)
    }
  }
  expect(doubled).toEqual([])
})

// The website's font files have no glyph for U+2011, so one would be drawn in another font.
Deno.test(`i18n site: no text has a non-breaking hyphen`, async () => {
  const found: string[] = []
  for (const [language, catalog] of Object.entries(await allCatalogs(`site`))) {
    for (const [key, message] of Object.entries(catalog)) {
      const text = typeof message === `string` ? message : Object.values(message).join(`\n`)
      if (text.includes(`\u2011`)) found.push(`${language}: ${key}`)
    }
  }
  expect(found).toEqual([])
})

// German keyboards print Ctrl as "Strg" (TRANSLATING.md), so a German shortcut hint says that.
Deno.test(`i18n de: every Ctrl key is written Strg`, async () => {
  const english: string[] = []
  for (const namespace of NAMESPACES) {
    const { languages } = await readCatalogs(new URL(`${namespace}/`, import.meta.url))
    const catalog = languages.de
    if (!catalog) throw new Error(`i18n/${namespace} has no de catalog.`)
    for (const [key, message] of Object.entries(catalog)) {
      const text = typeof message === `string` ? message : Object.values(message).join(`\n`)
      if (/\bCtrl\b/.test(text)) english.push(`${namespace}: ${key}`)
    }
  }
  expect(english).toEqual([])
})

// French puts a non-breaking space before `: ; ! ?` (TRANSLATING.md), so the mark never wraps onto
// a line of its own.
Deno.test(`i18n fr: every space before : ; ! ? is a non-breaking one`, async () => {
  const breaking: string[] = []
  for (const namespace of NAMESPACES) {
    const { languages } = await readCatalogs(new URL(`${namespace}/`, import.meta.url))
    const catalog = languages.fr
    if (!catalog) throw new Error(`i18n/${namespace} has no fr catalog.`)
    for (const [key, message] of Object.entries(catalog)) {
      const text = typeof message === `string` ? message : Object.values(message).join(`\n`)
      if (/ [:;!?]/.test(text)) breaking.push(`${namespace}: ${key}`)
    }
  }
  expect(breaking).toEqual([])
})

// The website's Export section names each spreadsheet of a household's ZIP with the headings that
// file carries, so the page and the file say the same in every language.
Deno.test(`i18n site: each Export fact names its CSV file and that file's headings, in order, in every language`, async () => {
  const app = await readCatalogs(new URL(`app/`, import.meta.url))
  const site = await readCatalogs(new URL(`site/`, import.meta.url))
  const facts = [
    [`FeatureExport.fileAccounts`, accountPortable],
    [`FeatureExport.fileCategories`, categoryPortable],
    [`FeatureExport.fileBudgets`, budgetPortable],
    [`FeatureExport.fileTransactions`, transactionPortable],
    [`FeatureExport.fileTransfers`, transferPortable],
    [`FeatureExport.fileGoals`, goalPortable],
  ] as const
  const wrong: string[] = []
  for (const language of LANGUAGES) {
    const appCatalog = language === `en` ? app.source : app.languages[language]
    const siteCatalog = language === `en` ? site.source : site.languages[language]
    if (!appCatalog || !siteCatalog) throw new Error(`No app or site catalog for ${language}.`)
    for (const [key, aggregate] of facts) {
      if (!aggregate.csv) throw new Error(`${aggregate.kind} has no spreadsheet.`)
      const headings = aggregate.csv.columns.map(({ header }) => appCatalog[header])
      const [file, columns = ``] = String(siteCatalog[key]).split(/ : |[:：] ?/, 2)
      const listed = columns.split(/, |، |、/)
      if (file !== `${aggregate.kind}.csv` || listed.join(`|`) !== headings.join(`|`)) {
        wrong.push(`${language}: ${key}`)
      }
    }
  }
  expect(wrong).toEqual([])
})

/** A namespace's catalog for every shipped language, English included. */
async function allCatalogs(
  namespace: (typeof NAMESPACES)[number],
): Promise<Record<string, Awaited<ReturnType<typeof readCatalogs>>["source"]>> {
  const dir = new URL(`${namespace}/`, import.meta.url)
  const { source, languages } = await readCatalogs(dir)
  return { en: source, ...languages }
}

// The operator and the person it is about read the same billing state.
Deno.test(`i18n: the admin says a trial in the product's own word`, async () => {
  const app = await allCatalogs(`app`)
  const admin = await allCatalogs(`admin`)
  const differing: string[] = []
  for (const language of LANGUAGES) {
    const word = app[language]?.[`GroupBillingPanel.statusTrial`]
    if (!word) throw new Error(`i18n/app/${language}.ts has no GroupBillingPanel.statusTrial.`)
    for (const key of [`AdminGroup.statusTrialing`, `AdminBilling.trial`]) {
      if (admin[language]?.[key] !== word) {
        differing.push(`${language}: set ${key} to "${word}" in i18n/admin/${language}.ts`)
      }
    }
  }
  expect(differing).toEqual([])
})

// A dialog that only confirms asks a question. A dialog holding a choice (change role, transfer,
// give a plan) has a plain title and is not listed.
const CONFIRM_TITLES = [
  `AdminUser.blockTitle`,
  `AdminUser.unblockTitle`,
  `AdminUser.endSessionsTitle`,
  `AdminUser.endSessionTitle`,
  `AdminUser.resetTitle`,
  `AdminUser.resetTotpTitle`,
  `AdminUser.deleteGuestTitle`,
  `AdminUser.unlinkTelegramTitle`,
  `AdminUser.removePictureTitle`,
  `AdminPersonDigest.turnOffTitle`,
  `AdminGroup.removeTitle`,
  `AdminGroup.removeTitleUnknown`,
  `AdminGroup.revokeTitle`,
  `AdminGroup.removeFileTitle`,
  `AdminGroup.removeFileTitleUnknown`,
]

Deno.test(`i18n admin: every confirm-only dialog's title is a question`, async () => {
  const admin = await allCatalogs(`admin`)
  const marks: Record<string, string> = { ar: `؟`, ja: `？`, "zh-CN": `？` }
  const statements: string[] = []
  for (const language of LANGUAGES) {
    const mark = marks[language] ?? `?`
    for (const key of CONFIRM_TITLES) {
      const title = admin[language]?.[key]
      if (typeof title !== `string` || !title.endsWith(mark)) {
        statements.push(`${language}: end ${key} with "${mark}" in i18n/admin/${language}.ts`)
      }
    }
  }
  expect(statements).toEqual([])
})

Deno.test(`i18n: invitation Revoke and Cancel have distinct labels (#2719)`, async () => {
  for (const [language, catalog] of Object.entries(await allCatalogs(`app`))) {
    const revoke = String(catalog[`GroupInvitations.revoke`]).trim()
    const cancel = String(catalog[`GroupInvitations.cancel`]).trim()
    expect({ language, revoke }).not.toEqual({ language, revoke: cancel })
  }
})

Deno.test(`i18n: a token row's visible Revoke never reads like Cancel, nor starts mid-sentence`, async () => {
  const { source, languages } = await readCatalogs(new URL(`app/`, import.meta.url))
  const shown = (text: string) => text.replace(/<name>.*<\/name>/, ``).trim()
  for (const [language, catalog] of [[`en`, source], ...Object.entries(languages)] as const) {
    const revoke = shown(String(catalog[`ApiTokens.revokeNamed`]))
    expect({ language, revoke }).not.toEqual({ language, revoke: catalog[`ApiTokens.cancel`] })
    // Japanese ties a name to its verb with a particle, which stays behind when the name is hidden.
    expect({ language, particle: revoke.startsWith(`を`) }).toEqual({ language, particle: false })
  }
})

// A demo guest's folded row (`firstSteps`) sits right above the card's heading (`title`).
Deno.test(`i18n: the first-steps row and the card's heading under it read differently`, async () => {
  const app = await allCatalogs(`app`)
  const same = LANGUAGES.filter((language) =>
    app[language]?.[`OnboardingCard.title`] === app[language]?.[`OnboardingCard.firstSteps`]
  ).map((language) =>
    `${language}: give OnboardingCard.title other words than OnboardingCard.firstSteps in ` +
    `i18n/app/${language}.ts`
  )
  expect(same).toEqual([])
})

Deno.test(`i18n: every English key is named somewhere in the code`, async () => {
  const texts = await sourceTexts()
  const unused: string[] = []
  // `errors` is keyed by the API's error codes, which a screen reads at run time.
  for (const namespace of NAMESPACES.filter((name) => name !== `errors`)) {
    const { source } = await readCatalogs(new URL(`${namespace}/`, import.meta.url))
    unused.push(...findUnusedKeys(source, texts).map((key) => `${namespace}: ${key}`))
  }
  expect(unused).toEqual([])
})

Deno.test(`i18n: a catalog that does not load, or exports no catalog, is named, with the fix`, async () => {
  const module = (code: string) => `data:application/typescript,${encodeURIComponent(code)}`
  expect(
    await importCatalog(module(`export default { "Frame.notes": "Notizen" }`), `i18n/app/de.ts`),
  )
    .toEqual({ "Frame.notes": `Notizen` })
  await expect(
    importCatalog(module(`export default { "Frame.notes": "Notizen" "x": "y" }`), `i18n/app/de.ts`),
  )
    .rejects.toThrow(
      /^i18n\/app\/de\.ts does not load \(.+\)\. Fix the file.+`deno task test` again\.$/s,
    )
  await expect(importCatalog(module(`export const notes = "Notizen"`), `i18n/app/de.ts`))
    .rejects.toThrow(
      /^i18n\/app\/de\.ts exports no catalog\. Start it with `export default \{`.+`deno task test` again\.$/,
    )
})
