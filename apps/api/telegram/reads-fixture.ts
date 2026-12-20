import { expect } from "@std/expect"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { formatMoney } from "@spy4x/platform/universal/money-core"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { type Account, AccountKind, AccountWidgetQuery } from "@domain/accounts"
import { type Category, CategoryKind, CategoryListQuery } from "@domain/categories"
import { GroupError, GroupGetQuery, GroupRole, GroupSelectedQuery } from "@domain/groups"
import { DEFAULT_PREFERENCES, UserMFAStatus } from "@domain/identity"
import { defaultHouseholdSettings, type RateLookup } from "@domain/money"
import type { UnitPrice } from "@domain/positions"
import { TransactionKind, TransactionLedgerQuery } from "@domain/transactions"
import { translatorFor } from "@server/telegram/words.ts"
import { MemoryAccountRepository } from "../_testing/memory-accounts.ts"
import { memoryBotEntries } from "../_testing/memory-bot-entries.ts"
import { MemoryCategoryRepository } from "../_testing/memory-categories.ts"
import { MemoryTransactionRepository } from "../_testing/memory-transactions.ts"
import { createSessionGate } from "../cqrs/session-gate.ts"
import { PreferencesGetQuery } from "../cqrs/queries.ts"
import { createAccountWidgetHandler } from "../features/accounts/handlers.ts"
import { createCategoryListHandler } from "../features/categories/handlers.ts"
import { createTransactionLedgerHandler } from "../features/transactions/handlers.ts"
import { createSeedBot, type TelegramLinkService } from "./bot.ts"
import { createTelegramProduct } from "./commands.ts"
import { fakeTelegram, TELEGRAM_USER_ID, textUpdate } from "./fake-telegram.ts"

/**
 * The read bot behind `reads.test.ts`: `/balance` and `/month` on the fake Telegram API, over the
 * real account, category and ledger handlers on in-memory repositories. Only Seed's group and
 * preference reads are stand-ins here, answering from the same memberships.
 */

export const OWNER = 1
export const VIEWER = 2
export const TG_VIEWER = TELEGRAM_USER_ID + 1
export const HOME = uuidV7()
export const OTHER = uuidV7()
export const AT = new Date(`2026-11-02T10:00:00.000Z`)
/** The day every stored rate carries, and how the English replies write it. */
const RATE_DATE = `2026-11-10`
export const RATE_DATE_TEXT = `Nov 10, 2026`
const COIN_DATE = `2026-11-09`
export const COIN_DATE_TEXT = `Nov 9, 2026`
/** What one unit of a currency buys in dollars, the household's base. */
export const RATES: Record<string, string> = { JPY: `0.0065`, EUR: `1.25` }
export const EN = translatorFor(`en`)
/** A value as the bot isolates it inside a message: between FSI and PDI. */
export const iso = (value: string) => `⁨${value}⁩`
export const usd = (amount: number) => iso(formatMoney(amount, `USD`, `en`, { decimals: 2 }))

export function account(name: string, currency: string, more: Partial<Account> = {}): Account {
  return {
    id: uuidV7(),
    groupId: HOME,
    name,
    kind: AccountKind.CASH,
    currency,
    startingBalance: 0,
    aliases: [],
    archivedAt: null,
    isDefault: false,
    valueSetOn: null,
    version: 1,
    changeSequence: `1`,
    createdByUserId: OWNER,
    updatedByUserId: OWNER,
    createdAt: AT,
    updatedAt: AT,
    deletedAt: null,
    ...more,
  }
}

export function category(name: string, kind: CategoryKind, more: Partial<Category> = {}): Category {
  return {
    id: uuidV7(),
    groupId: HOME,
    name,
    kind,
    icon: `tag`,
    color: `#c2410c`,
    parentId: null,
    aliases: [],
    archivedAt: null,
    version: 1,
    changeSequence: `1`,
    createdByUserId: OWNER,
    updatedByUserId: OWNER,
    createdAt: AT,
    updatedAt: AT,
    ...more,
  }
}

interface Options {
  now?: Date
  timeZone?: string
  accounts?: Account[]
  categories?: Category[]
  /** The household's positions, each with its holding's stored price. */
  holdings?: { quantity: string; price: UnitPrice | null }[]
  /** The household's name. */
  name?: string
  /** The owner's selected household, read as it is stored. */
  selection?: string | null
  /** The owner's region format preference. */
  locale?: string | null
  /** Runs right after the household's name was read, before any money is. */
  afterGroupRead?: () => void
  /** Runs right after the selection was read. */
  afterSelection?: () => void
}

/** The bot over the buses, an owner, a viewer and a fake Telegram. */
export function readBot(options: Options = {}) {
  const memberships = new Map<string, GroupRole>([
    [`${HOME}:${OWNER}`, GroupRole.OWNER],
    [`${HOME}:${VIEWER}`, GroupRole.VIEWER],
    [`${OTHER}:${OWNER}`, GroupRole.OWNER],
  ])
  const groups = {
    roleOf: (groupId: string, userId: number) =>
      Promise.resolve(memberships.get(`${groupId}:${userId}`) ?? null),
  }
  const accounts = new MemoryAccountRepository()
  const held = options.accounts ?? []
  for (const one of held) accounts.accounts.set(one.id, one)
  const categories = new MemoryCategoryRepository()
  for (const one of options.categories ?? []) categories.categories.set(one.id, one)
  const ledgerRates = (base: string, quote: string): Promise<ExchangeRate | null> => {
    const rate = quote === `USD` ? RATES[base] : undefined
    return Promise.resolve(
      rate ? { base, quote, rate, date: RATE_DATE, source: `test` } : null,
    )
  }
  const transactions = new MemoryTransactionRepository({
    accounts: new Map(
      held.map((one) => [one.id, { groupId: one.groupId, currency: one.currency }]),
    ),
    categories: new Map(
      (options.categories ?? []).map((one) => [one.id, {
        groupId: one.groupId,
        kind: one.kind,
        parentId: one.parentId,
      }]),
    ),
    timeZones: new Map([[HOME, options.timeZone ?? `UTC`]]),
    rates: ledgerRates,
  })
  const settings = {
    get: (groupId: string) =>
      Promise.resolve({ ...defaultHouseholdSettings(groupId), baseCurrency: `USD` }),
  }
  const rates = {
    lookup: async (base: string, quote: string): Promise<RateLookup> => {
      const rate = await ledgerRates(base, quote)
      return rate ? { found: true, rate } : { found: false, reason: `no-rate` }
    },
    coinPrices: () => Promise.resolve([{ coin: `BTC`, price: `60000`, date: COIN_DATE }]),
  }
  const now = () => options.now ?? AT

  const queryBus = new QueryBus()
  queryBus.use(createSessionGate([]))
  queryBus.register(
    AccountWidgetQuery,
    createAccountWidgetHandler({
      accounts,
      groups,
      settings,
      rates,
      holdings: () => Promise.resolve(options.holdings ?? []),
      today: () => RATE_DATE,
    }),
  )
  queryBus.register(CategoryListQuery, createCategoryListHandler({ categories, groups }))
  queryBus.register(
    TransactionLedgerQuery,
    createTransactionLedgerHandler({ transactions, groups, settings, now }),
  )
  queryBus.register(GroupSelectedQuery, ({ data }) => {
    const stored = data.actor.userId === OWNER && options.selection !== undefined
      ? options.selection
      : [...memberships.keys()].find((key) => key.endsWith(`:${data.actor.userId}`))?.split(`:`)[0]
    options.afterSelection?.()
    return Promise.resolve({ groupId: stored ?? null, version: 1 })
  })
  queryBus.register(GroupGetQuery, ({ data }) => {
    if (!memberships.has(`${data.groupId}:${data.actor.userId}`)) {
      throw new GroupError(`GROUP_NOT_FOUND`, `Group not found`)
    }
    options.afterGroupRead?.()
    return Promise.resolve({
      group: {
        id: data.groupId,
        name: data.groupId === HOME ? options.name ?? `Home` : `Other`,
        timeZone: options.timeZone ?? `UTC`,
      },
    }) as never
  })
  queryBus.register(PreferencesGetQuery, () =>
    Promise.resolve({
      version: 1,
      value: { ...DEFAULT_PREFERENCES, locale: options.locale ?? null },
    }) as never)

  const linked = new Map([[TELEGRAM_USER_ID, OWNER], [TG_VIEWER, VIEWER]])
  const links: TelegramLinkService = {
    account: (telegramUserId) => {
      const userId = linked.get(telegramUserId)
      return Promise.resolve(
        userId ? { userId, firstName: ``, mfa: UserMFAStatus.NOT_CONFIGURED } : null,
      )
    },
    prepare: () => Promise.resolve(null),
    spend: () => Promise.resolve(),
    link: () => Promise.resolve(`stale`),
    unlink: () => Promise.resolve(false),
  }
  const telegram = fakeTelegram()
  const values = new Map<string, string>()
  const store = {
    get: (key: string) => Promise.resolve(values.get(key) ?? null),
    set: (key: string, value: string) => (values.set(key, value), Promise.resolve()),
    del: (key: string) => (values.delete(key), Promise.resolve()),
  }
  const bot = createSeedBot({
    client: telegram.client,
    username: `pursekin_bot`,
    store,
    webAppUrl: `https://app.example.com`,
    links,
    product: createTelegramProduct({
      queryBus,
      commandBus: new CommandBus(),
      store,
      now,
      botEntries: memoryBotEntries(),
    }),
  })

  return {
    queryBus,
    /** Takes `userId` out of the household, as the owner's removal does. */
    remove: (groupId: string, userId: number) => memberships.delete(`${groupId}:${userId}`),
    /** Stores one entry on `date`; an income in an expense category is a refund. */
    entry: async (
      into: Account,
      to: Category,
      kind: TransactionKind,
      amount: number,
      date = `2026-11-05`,
      parts?: { categoryId: string; amount: number }[],
    ) => {
      await transactions.create({
        groupId: into.groupId,
        id: uuidV7(),
        accountId: into.id,
        categoryId: to.id,
        kind,
        amount,
        currency: into.currency,
        memo: ``,
        date,
        parts,
        allowance: null,
      }, OWNER)
    },
    /** Sends `text` and answers with the one message the bot sent for it. */
    ask: async (text: string, from = TELEGRAM_USER_ID, language?: string) => {
      const before = telegram.sent().length
      await bot.handleUpdate(textUpdate(text, { from, language }))
      const replies = telegram.sent().slice(before)
      expect(replies.length).toBe(1)
      return replies[0] as string
    },
  }
}

export const cash = () => account(`Cash`, `USD`, { startingBalance: 10_000 })
export const food = () => category(`Food`, CategoryKind.EXPENSE)
export const salary = () => category(`Salary`, CategoryKind.INCOME)
