import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { formatMoney } from "@spy4x/platform/universal/money-core"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import { GroupError } from "@domain/groups"
import { LANGUAGES, UserMFAStatus } from "@domain/identity"
import { TransactionKind, TransactionLedgerQuery } from "@domain/transactions"
import { translatorFor } from "@server/telegram/words.ts"
import { TELEGRAM_USER_ID } from "./fake-telegram.ts"
import { PICK_MAX } from "./entries.ts"
import { LEFT_OUT_NAMED, MESSAGE_MAX } from "./reads.ts"
import {
  account,
  AT,
  cash,
  category,
  COIN_DATE_TEXT,
  EN,
  food,
  HOME,
  iso,
  OTHER,
  OWNER,
  RATE_DATE_TEXT,
  RATES,
  readBot,
  salary,
  TG_VIEWER,
  usd,
  VIEWER,
} from "./reads-fixture.ts"

/**
 * `/balance` and `/month` on the fake Telegram API, over the read bot in `reads-fixture.ts`. That a
 * transfer never reaches the ledger is proven against Postgres in
 * `tests/integration/money-overview.integration.test.ts`.
 */

describe(`/balance in the Telegram bot`, () => {
  it(`starts with the household's name and lists each open account in its own currency`, async () => {
    const bot = readBot({
      accounts: [cash(), account(`Wallet`, `JPY`, { startingBalance: 5000 })],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply.split(`\n`)[0]).toBe(iso(`Home`))
    expect(reply).toContain(`${iso(`Cash`)}: ${usd(10_000)}`)
    expect(reply).toContain(`${iso(`Wallet`)}: ${iso(`¥5,000`)}`)
  })

  it(`says the total is about, with the rate date, when a rate was used`, async () => {
    const bot = readBot({
      accounts: [cash(), account(`Wallet`, `JPY`, { startingBalance: 10_000 })],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`Net worth: about ${usd(10_000 + 6_500)}`)
    expect(reply).toContain(`At the exchange rates of ${iso(RATE_DATE_TEXT)}`)
  })

  it(`names the coin price date apart from the rate date when a coin was valued`, async () => {
    const bot = readBot({
      accounts: [cash(), account(`Coins`, `BTC`, { kind: AccountKind.CRYPTO })],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`Coin prices of ${iso(COIN_DATE_TEXT)}. Data provided by CoinGecko.`)
    expect(reply).toContain(`At the exchange rates of ${iso(RATE_DATE_TEXT)}`)
  })

  it(`counts holdings at their price, says about with the price date, and counts those left out`, async () => {
    const bot = readBot({
      accounts: [cash()],
      holdings: [
        { quantity: `10.00000000`, price: { price: `5`, currency: `USD`, date: `2026-11-04` } },
        { quantity: `1.00000000`, price: null },
      ],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`Net worth: about ${usd(10_000 + 5_000)}`)
    expect(reply).toContain(`Position prices of ${iso(`Nov 4, 2026`)}`)
    expect(reply).toContain(EN.t(`AccountsTotal.positionsLeftOut`, { count: 1 }))
  })

  it(`says neither about nor a date when no account needed a rate`, async () => {
    const bot = readBot({ accounts: [cash()] })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`Net worth: ${usd(10_000)}`)
    expect(reply).not.toContain(`about`)
    expect(reply).not.toContain(`exchange rates of`)
  })

  it(`names a currency with no rate and keeps its amount out of the total (R8)`, async () => {
    const bot = readBot({
      accounts: [cash(), account(`Baht`, `THB`, { startingBalance: 99_900 })],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`Net worth: ${usd(10_000)}`)
    expect(reply).toContain(`Leaves out 1 account: no exchange rate for ${iso(`THB`)} yet.`)
  })

  it(`gives no number when no account could be converted`, async () => {
    const bot = readBot({ accounts: [account(`Baht`, `THB`, { startingBalance: 99_900 })] })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(EN.t(`TelegramBot.noTotal`))
    expect(reply).not.toContain(`Net worth:`)
  })

  it(`gives no number for a total too large to be exact`, async () => {
    const bot = readBot({
      accounts: [
        account(`Vault`, `USD`, { startingBalance: Number.MAX_SAFE_INTEGER }),
        account(`Safe`, `USD`, { startingBalance: Number.MAX_SAFE_INTEGER }),
      ],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(EN.t(`AccountsTotal.tooLarge`))
    expect(reply).not.toContain(`Net worth:`)
  })

  it(`says an account's balance is too large to show instead of failing (#617)`, async () => {
    // Past the safe range, as entries can sum to: the repository answers no balance for it.
    const bot = readBot({
      accounts: [cash(), account(`Vault`, `USD`, { startingBalance: Number.MAX_SAFE_INTEGER + 2 })],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`${iso(`Cash`)}: ${usd(10_000)}`)
    expect(reply).toContain(`${iso(`Vault`)}: ${EN.t(`Accounts.balanceTooLarge`)}`)
    expect(reply).toContain(EN.t(`AccountsTotal.tooLarge`))
    expect(reply).not.toContain(`Net worth:`)
  })

  it(`counts an archived account in the total and does not list it`, async () => {
    const bot = readBot({
      accounts: [cash(), account(`Old`, `USD`, { startingBalance: 2_500, archivedAt: AT })],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`Net worth: ${usd(12_500)}`)
    expect(reply).toContain(EN.t(`AccountWidgets.archived`, { count: 1 }))
    expect(reply).not.toContain(iso(`Old`))
  })

  it(`lists at most ${PICK_MAX} accounts and counts the rest`, async () => {
    const many = Array.from({ length: PICK_MAX + 5 }, (_, at) => account(`A${at}`, `USD`))
    const bot = readBot({ accounts: many })

    const lines = (await bot.ask(`/balance`)).split(`\n`)

    expect(lines.filter((line) => line.startsWith(iso(`A`).slice(0, 2))).length).toBe(PICK_MAX)
    expect(lines.at(-1)).toBe(EN.t(`TelegramBot.moreAccounts`, { count: 5 }))
  })

  it(`names at most ${LEFT_OUT_NAMED} left-out currencies and counts the rest`, async () => {
    const codes = Intl.supportedValuesOf(`currency`)
      .filter((code) => !RATES[code] && code !== `USD`)
      .slice(0, LEFT_OUT_NAMED + 4)
    const bot = readBot({ accounts: [cash(), ...codes.map((code) => account(code, code))] })

    const reply = await bot.ask(`/balance`)

    expect(reply).toContain(`Leaves out ${codes.length} accounts`)
    expect(reply).toContain(iso(codes[LEFT_OUT_NAMED - 1]))
    expect(reply).not.toContain(`for ${iso(codes[LEFT_OUT_NAMED])}`)
    expect(reply).toContain(EN.t(`TelegramBot.moreCurrencies`, { count: 4 }))
  })

  it(`shows the total and the count alone when every account is archived`, async () => {
    const bot = readBot({
      accounts: [account(`Old`, `USD`, { startingBalance: 2_500, archivedAt: AT })],
    })

    const reply = await bot.ask(`/balance`)

    expect(reply.split(`\n`)).toEqual([
      iso(`Home`),
      `Net worth: ${usd(2_500)}`,
      EN.t(`AccountWidgets.archived`, { count: 1 }),
    ])
  })

  it(`writes amounts in the person's region format, else in Telegram's language`, async () => {
    const german = iso(formatMoney(10_000, `USD`, `de`, { decimals: 2 }))

    const saved = await readBot({ accounts: [cash()], locale: `de` }).ask(`/balance`)
    const reported = await readBot({ accounts: [cash()] })
      .ask(`/balance`, TELEGRAM_USER_ID, `de`)

    expect(saved).toContain(`Net worth: ${german}`)
    expect(reported).toContain(german)
  })

  it(`splits the total into assets and debts right under it when the household owes something`, async () => {
    const bot = readBot({
      accounts: [
        cash(),
        account(`Loan`, `USD`, { kind: AccountKind.LIABILITY, startingBalance: -4_000 }),
      ],
    })

    const lines = (await bot.ask(`/balance`)).split(`\n`)

    expect(lines.slice(0, 3)).toEqual([
      iso(`Home`),
      `Net worth: ${usd(6_000)}`,
      EN.t(`AccountsTotal.split`, { assets: usd(10_000), debts: usd(4_000) }),
    ])
  })

  it(`says the household has no account when it has none`, async () => {
    const bot = readBot()

    expect(await bot.ask(`/balance`)).toBe(EN.t(`TelegramBot.noAccount`))
  })
})

describe(`/month in the Telegram bot`, () => {
  it(`equals the ledger read's converted figure for USD and JPY expenses (R8)`, async () => {
    const dollars = cash()
    const yen = account(`Wallet`, `JPY`)
    const groceries = food()
    const bot = readBot({ accounts: [dollars, yen], categories: [groceries] })
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 1_000)
    await bot.entry(yen, groceries, TransactionKind.EXPENSE, 1_000)

    const reply = await bot.ask(`/month`)

    const { ledger } = await bot.queryBus.execute(
      new TransactionLedgerQuery({
        actor: {
          userId: OWNER,
          userMfa: UserMFAStatus.NOT_CONFIGURED,
          sessionSecondFactor: SecondFactorStatus.Completed,
        },
        groupId: HOME,
        from: `2026-11-01`,
        to: `2026-11-30`,
      }),
    )
    expect(ledger.spending).toBe(1_650)
    expect(reply).toContain(`Spending: about ${usd(ledger.spending!)}`)
    expect(reply).toContain(`Net: about ${usd(ledger.net!)}`)
  })

  it(`names a currency with no rate and keeps its amount out of the sum (R8)`, async () => {
    const dollars = cash()
    const baht = account(`Baht`, `THB`)
    const groceries = food()
    const bot = readBot({ accounts: [dollars, baht], categories: [groceries] })
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 1_000)
    await bot.entry(baht, groceries, TransactionKind.EXPENSE, 77_700)

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(`Spending: ${usd(1_000)}`)
    expect(reply).toContain(`Leaves out spending in ${iso(`THB`)}: no exchange rate for it yet.`)
  })

  it(`shows no figure for a side made only of entries with no rate`, async () => {
    const baht = account(`Baht`, `THB`)
    const groceries = food()
    const bot = readBot({ accounts: [baht], categories: [groceries] })
    await bot.entry(baht, groceries, TransactionKind.EXPENSE, 77_700)

    const reply = await bot.ask(`/month`)

    expect(reply).not.toContain(`Spending:`)
    expect(reply).not.toContain(`Net:`)
    expect(reply).toContain(`Leaves out spending in ${iso(`THB`)}`)
    expect(reply).toContain(`Leaves out income and spending in ${iso(`THB`)}`)
  })

  it(`says about with each side's own rate date only on the side that used a rate`, async () => {
    const dollars = cash()
    const yen = account(`Wallet`, `JPY`)
    const groceries = food()
    const pay = salary()
    const bot = readBot({ accounts: [dollars, yen], categories: [groceries, pay] })
    await bot.entry(dollars, pay, TransactionKind.INCOME, 5_000)
    await bot.entry(yen, groceries, TransactionKind.EXPENSE, 1_000)

    const lines = (await bot.ask(`/month`)).split(`\n`)

    const rates = `Converted at each day's exchange rate, the latest from ${iso(RATE_DATE_TEXT)}`
    expect(lines[lines.indexOf(`Income: ${usd(5_000)}`) + 1]).not.toBe(rates)
    expect(lines[lines.indexOf(`Spending: about ${usd(650)}`) + 1]).toBe(rates)
    expect(lines).toContain(`Net: about ${usd(4_350)}`)
  })

  it(`says neither about nor a date when nothing needed a rate`, async () => {
    const dollars = cash()
    const groceries = food()
    const bot = readBot({ accounts: [dollars], categories: [groceries] })
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 1_000)

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(`Spending: ${usd(1_000)}`)
    expect(reply).not.toContain(`about`)
    expect(reply).not.toContain(`exchange rate`)
  })

  it(`takes this month in the household's zone, not in UTC`, async () => {
    const dollars = cash()
    const groceries = food()
    const bot = readBot({
      // Still November in UTC, already December in Tokyo.
      now: new Date(`2026-11-30T20:00:00.000Z`),
      timeZone: `Asia/Tokyo`,
      accounts: [dollars],
      categories: [groceries],
    })
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 1_000, `2026-11-30`)
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 2_500, `2026-12-01`)

    const reply = await bot.ask(`/month`)

    expect(reply.split(`\n`)[0]).toBe(`${iso(`Home`)} · ${iso(`December 2026`)}`)
    expect(reply).toContain(`Spending: ${usd(2_500)}`)
  })

  it(`lowers spending by a refund and does not count it as income`, async () => {
    const dollars = cash()
    const groceries = food()
    const bot = readBot({ accounts: [dollars], categories: [groceries] })
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 4_000)
    await bot.entry(dollars, groceries, TransactionKind.INCOME, 1_500)

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(`Income: ${usd(0)}`)
    expect(reply).toContain(`Spending: ${usd(2_500)}`)
    expect(reply).toContain(`Net: ${usd(-2_500)}`)
  })

  it(`ranks top-level categories as the overview does, a child inside its parent`, async () => {
    const dollars = cash()
    const parent = food()
    const child = category(`Groceries`, CategoryKind.EXPENSE, { parentId: parent.id })
    const bot = readBot({ accounts: [dollars], categories: [parent, child] })
    await bot.entry(dollars, child, TransactionKind.EXPENSE, 3_000)

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(`${iso(`Food`)}: ${usd(3_000)}`)
    expect(reply).not.toContain(iso(`Groceries`))
  })

  it(`counts a split entry's parts under their own categories, not the whole under the first`, async () => {
    const dollars = cash()
    const [groceries, home] = [food(), category(`Home`, CategoryKind.EXPENSE)]
    const bot = readBot({ accounts: [dollars], categories: [groceries, home] })
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 1_000, `2026-11-05`, [
      { categoryId: groceries.id, amount: 700 },
      { categoryId: home.id, amount: 300 },
    ])

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(`${iso(`Food`)}: ${usd(700)}`)
    expect(reply).toContain(`${iso(`Home`)}: ${usd(300)}`)
    expect(reply).not.toContain(`${iso(`Food`)}: ${usd(1_000)}`)
  })

  it(`names the top five categories and counts the rest`, async () => {
    const dollars = cash()
    const many = Array.from(
      { length: 7 },
      (_, at) => category(`Category ${at + 1}`, CategoryKind.EXPENSE),
    )
    const bot = readBot({ accounts: [dollars], categories: many })
    for (const [at, one] of many.entries()) {
      await bot.entry(dollars, one, TransactionKind.EXPENSE, 1_000 * (at + 1))
    }

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(iso(`Category 7`))
    expect(reply).toContain(iso(`Category 3`))
    expect(reply).not.toContain(iso(`Category 2`))
    expect(reply).toContain(EN.t(`MoneyWidgets.categoriesMore`, { count: 2 }))
  })

  it(`gives no number for a month too large to be exact`, async () => {
    const dollars = cash()
    const groceries = food()
    const pay = salary()
    const bot = readBot({ accounts: [dollars], categories: [groceries, pay] })
    await bot.entry(dollars, pay, TransactionKind.INCOME, Number.MAX_SAFE_INTEGER)
    await bot.entry(dollars, pay, TransactionKind.INCOME, Number.MAX_SAFE_INTEGER)
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 1_000)

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(EN.t(`MoneyWidgets.incomeTooLarge`))
    expect(reply).toContain(EN.t(`MoneyWidgets.spendingTooLarge`))
    expect(reply).toContain(EN.t(`MoneyWidgets.netTooLarge`))
    expect(reply).not.toMatch(/\$/)
  })
})

describe(`/month when only the ranking is too large`, () => {
  it(`keeps the figures and lists no category`, async () => {
    const dollars = cash()
    const first = category(`First`, CategoryKind.EXPENSE)
    const second = category(`Second`, CategoryKind.EXPENSE)
    const refunded = category(`Refunded`, CategoryKind.EXPENSE)
    const bot = readBot({ accounts: [dollars], categories: [first, second, refunded] })
    await bot.entry(dollars, first, TransactionKind.EXPENSE, Number.MAX_SAFE_INTEGER)
    await bot.entry(dollars, second, TransactionKind.EXPENSE, Number.MAX_SAFE_INTEGER)
    await bot.entry(dollars, refunded, TransactionKind.INCOME, Number.MAX_SAFE_INTEGER)

    const reply = await bot.ask(`/month`)

    expect(reply).toContain(`Spending: ${usd(Number.MAX_SAFE_INTEGER)}`)
    expect(reply).toContain(EN.t(`MoneyWidgets.spendingTooLarge`))
    expect(reply).not.toContain(iso(`First`))
  })
})

describe(`who may read a household`, () => {
  it(`answers a viewer's /balance and /month`, async () => {
    const dollars = cash()
    const groceries = food()
    const bot = readBot({ accounts: [dollars], categories: [groceries] })
    await bot.entry(dollars, groceries, TransactionKind.EXPENSE, 1_000)

    expect(await bot.ask(`/balance`, TG_VIEWER)).toContain(`Net worth: ${usd(10_000)}`)
    expect(await bot.ask(`/month`, TG_VIEWER)).toContain(`Spending: ${usd(1_000)}`)
  })

  for (const command of [`/balance`, `/month`]) {
    it(`${command} says there is no household once a removed member's selection falls away`, async () => {
      const bot = readBot({ accounts: [cash()] })
      bot.remove(HOME, VIEWER)

      expect(await bot.ask(command, TG_VIEWER)).toBe(EN.t(`TelegramBot.noHousehold`))
    })

    it(`${command} gives no figures when membership ends right after the selection is read`, async () => {
      const bot = readBot({
        accounts: [cash()],
        afterSelection: () => bot.remove(HOME, OWNER),
      })

      expect(await bot.ask(command)).toBe(EN.t(`TelegramBot.notMember`))
    })

    it(`${command} gives no figures when membership ends right before the money is read`, async () => {
      const bot = readBot({
        accounts: [cash()],
        afterGroupRead: () => bot.remove(HOME, OWNER),
      })

      expect(await bot.ask(command)).toBe(EN.t(`TelegramBot.notMember`))
    })

    it(`${command} never reads a household the person is not in`, async () => {
      const theirs = account(`Theirs`, `USD`, { groupId: OTHER, startingBalance: 123_456 })
      const bot = readBot({ accounts: [theirs], selection: OTHER })
      bot.remove(OTHER, OWNER)

      const reply = await bot.ask(command)

      expect(reply).toBe(EN.t(`TelegramBot.notMember`))
    })

    it(`${command} does not call another failure a lost membership`, async () => {
      const bot = readBot({
        accounts: [cash()],
        afterSelection: () => {
          throw new GroupError(`ROLE_INSUFFICIENT`, `Not allowed`)
        },
      })

      await expect(bot.ask(command)).rejects.toThrow(`Not allowed`)
    })
  }

  it(`names the household it read, so a person in several knows which one answered`, async () => {
    const bot = readBot({ accounts: [cash()], selection: OTHER })

    expect((await bot.ask(`/month`)).split(`\n`)[0]).toContain(iso(`Other`))
  })
})

describe(`every language`, () => {
  for (const language of LANGUAGES) {
    it(`answers /balance and /month in ${language} with no missing word`, async () => {
      const dollars = cash()
      const yen = account(`Wallet`, `JPY`, { startingBalance: 1_000 })
      const baht = account(`Baht`, `THB`, { startingBalance: 1_000 })
      const groceries = food()
      const pay = salary()
      const bot = readBot({
        accounts: [dollars, yen, baht, account(`Old`, `USD`, { archivedAt: AT })],
        categories: [groceries, pay],
      })
      await bot.entry(dollars, pay, TransactionKind.INCOME, 5_000)
      await bot.entry(yen, groceries, TransactionKind.EXPENSE, 1_000)
      await bot.entry(baht, groceries, TransactionKind.EXPENSE, 1_000)
      const t = translatorFor(language)

      const balance = await bot.ask(`/balance`, TELEGRAM_USER_ID, language)
      const month = await bot.ask(`/month`, TELEGRAM_USER_ID, language)

      expect(balance).toContain(t.t(`AccountsTotal.title`))
      expect(month).toContain(t.t(`MoneyWidgets.spendingTitle`))
      for (const reply of [balance, month]) {
        expect(reply).not.toMatch(/TelegramBot\.|AccountsTotal\.|MoneyWidgets\.|\{\w+\}/)
      }
    })
  }

  it(`answers in English when Telegram reports a language code nobody knows`, async () => {
    const bot = readBot({ accounts: [cash()] })

    const reply = await bot.ask(`/balance`, TELEGRAM_USER_ID, `x`.repeat(10_000))

    expect(reply).toContain(`Net worth: ${usd(10_000)}`)
  })
})

describe(`Telegram's message limit`, () => {
  /** A name of 60 characters that each take two UTF-16 units, the longest the app accepts. */
  const LONG_NAME = `𝒜`.repeat(60)
  const CODES = Intl.supportedValuesOf(`currency`).filter((code) => !RATES[code] && code !== `USD`)

  /** The largest household the app allows, every name at its longest, no currency with a rate. */
  function worstCase() {
    const accounts = CODES.slice(0, 100).map((code) =>
      account(LONG_NAME, code, { startingBalance: 1_000_000_000_000 })
    )
    const categories = Array.from(
      { length: 8 },
      (_, at) => category(`${at}${`𝒜`.repeat(59)}`, CategoryKind.EXPENSE),
    )
    const dated = [
      account(LONG_NAME, `JPY`, { startingBalance: 1_000_000_000_000 }),
      account(LONG_NAME, `BTC`, { kind: AccountKind.CRYPTO, startingBalance: 100_000_000 }),
      account(LONG_NAME, `USD`, { archivedAt: AT }),
    ]
    return { accounts: [cash(), ...dated, ...accounts], categories, name: `𝒜`.repeat(100) }
  }

  for (const language of LANGUAGES) {
    it(`keeps /balance within the limit in ${language} and says how many it left out`, async () => {
      const bot = readBot(worstCase())

      const reply = await bot.ask(`/balance`, TELEGRAM_USER_ID, language)

      expect(reply.length).toBeLessThanOrEqual(MESSAGE_MAX)
      expect(reply).toContain(iso(LONG_NAME))
      expect(reply.split(`\n`).at(-1)).toMatch(/\d/)
    })

    it(`keeps /month within the limit in ${language}`, async () => {
      const worst = worstCase()
      const bot = readBot(worst)
      for (const [at, into] of worst.accounts.entries()) {
        const to = worst.categories[at % worst.categories.length]
        await bot.entry(into, to, TransactionKind.EXPENSE, 1_000)
        await bot.entry(into, to, TransactionKind.INCOME, 500)
      }

      const reply = await bot.ask(`/month`, TELEGRAM_USER_ID, language)

      expect(reply.length).toBeLessThanOrEqual(MESSAGE_MAX)
    })
  }
})
