import { expect, type Page, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"

/** Each comparison, with the other tool's own pages its table says its facts come from. */
const COMPARISONS = [
  {
    slug: `ynab-multiple-currencies`,
    name: `YNAB`,
    checked: `2026-11-19`,
    sources: [
      `https://www.ynab.com/pricing`,
      `https://support.ynab.com/en_us/using-multiple-currencies-in-ynab-a-guide-SyBF6PHno`,
      `https://www.ynab.com/features/subscription-sharing`,
    ],
  },
  {
    slug: `actual-budget`,
    name: `Actual Budget`,
    checked: `2026-11-19`,
    sources: [
      `https://actualbudget.org/docs/budgeting/multi-currency/`,
      `https://actualbudget.org/docs/config/multi-user/`,
      `https://actualbudget.org/`,
      `https://actualbudget.org/docs/advanced/bank-sync/`,
      `https://actualbudget.org/docs/transactions/importing/`,
      `https://actualbudget.org/docs/install/`,
      `https://github.com/actualbudget/actual`,
    ],
  },
  {
    slug: `firefly-iii`,
    name: `Firefly III`,
    checked: `2026-11-18`,
    sources: [
      `https://docs.firefly-iii.org/references/faq/firefly-iii/general/`,
      `https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/`,
      `https://docs.firefly-iii.org/explanation/financial-concepts/exchange-rates/`,
      `https://docs.firefly-iii.org/tutorials/firefly-iii/importing-data/`,
      `https://github.com/firefly-iii/firefly-iii`,
    ],
  },
  {
    slug: `monarch-money-europe`,
    name: `Monarch Money`,
    checked: `2026-12-20`,
    sources: [
      `https://help.monarch.com/hc/en-us/articles/360048393552-International-Accounts-and-Currency`,
      `https://help.monarch.com/hc/en-us/articles/19985735202068-Monarch-FAQs`,
      `https://help.monarch.com/hc/en-us/articles/20926382202004-Monarch-for-Couples-and-Households`,
      `https://help.monarch.com/hc/en-us/articles/33707613533972-Understanding-Data-Providers-and-Connections`,
      `https://help.monarch.com/hc/en-us/articles/41855507661076-Investments-in-Monarch`,
      `https://www.monarch.com/terms`,
      `https://www.monarch.com/pricing`,
    ],
  },
  {
    slug: `copilot-money-android-europe`,
    name: `Copilot Money`,
    checked: `2026-12-20`,
    sources: [
      `https://help.copilot.money/en/articles/13157382-web-faq`,
      `https://help.copilot.money/en/articles/10715424-international-currency`,
      `https://help.copilot.money/en/articles/16543806-households-overview`,
      `https://help.copilot.money/en/articles/10768078-how-do-you-get-my-financial-data`,
      `https://copilot.money/`,
      `https://copilot.money/terms-of-service`,
      `https://copilot.money/pricing`,
    ],
  },
  {
    slug: `maybe-finance-alternative`,
    name: `Sure`,
    checked: `2026-12-20`,
    sources: [
      `https://github.com/we-promise/sure`,
      `https://github.com/we-promise/sure/releases`,
      `https://github.com/we-promise/sure/blob/main/docs/llm-guides/architecture.md`,
      `https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md`,
      `https://github.com/we-promise/sure/blob/main/docs/hosting/ai.md`,
    ],
  },
  {
    slug: `zenmoney-alternative`,
    name: `Zenmoney`,
    checked: `2026-12-11`,
    sources: [
      `https://zenmoney.ru/`,
      `https://zenmoney.ru/a/`,
      `https://zenmoney.ru/ai/`,
      `https://zenmoney.ru/legal/agreement/`,
    ],
  },
  {
    slug: `coinkeeper-alternative`,
    name: `CoinKeeper`,
    checked: `2026-12-11`,
    sources: [
      `https://coinkeeper.me/#pricing`,
      `https://coinkeeper.me/`,
      `https://ruhelp.coinkeeper.me/f5fdc592747f4f159c10c2ab7446890e`,
      `https://coinkeeper.me/#faq`,
      `https://about.coinkeeper.me/terms`,
    ],
  },
  {
    slug: `spendee`,
    name: `Spendee`,
    checked: `2026-12-29`,
    sources: [
      `https://www.spendee.com/pricing/`,
      `https://www.spendee.com/features/`,
      `https://www.spendee.com/help/magic-ai-scan/`,
      `https://www.spendee.com/help/shared-wallets/`,
      `https://www.spendee.com/help/share-budgets/`,
      `https://www.spendee.com/help/currency-exchange-rate/`,
      `https://www.spendee.com/terms-of-use/`,
    ],
  },
  {
    slug: `firefly-iii-vs-actual-budget-vs-sure`,
    name: `Firefly III, Actual Budget and Sure`,
    names: [`Firefly III`, `Actual Budget`, `Sure`],
    checked: `2026-12-20`,
    sources: [
      `https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/`,
      `https://docs.firefly-iii.org/explanation/financial-concepts/exchange-rates/`,
      `https://docs.firefly-iii.org/references/faq/firefly-iii/general/`,
      `https://docs.firefly-iii.org/tutorials/firefly-iii/importing-data/`,
      `https://github.com/firefly-iii/firefly-iii`,
      `https://actualbudget.org/docs/budgeting/multi-currency/`,
      `https://actualbudget.org/docs/config/multi-user/`,
      `https://actualbudget.org/docs/advanced/bank-sync/`,
      `https://actualbudget.org/docs/transactions/importing/`,
      `https://actualbudget.org/docs/install/`,
      `https://github.com/actualbudget/actual`,
      `https://github.com/we-promise/sure/blob/main/docs/llm-guides/architecture.md`,
      `https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md`,
      `https://github.com/we-promise/sure/blob/main/docs/api/imports.md`,
      `https://github.com/we-promise/sure/blob/main/docs/hosting/docker.md`,
      `https://github.com/we-promise/sure`,
    ],
  },
]
/** English and the one right-to-left language: each prefix the pages are checked under. */
const LANGUAGES = [{ prefix: ``, dir: `ltr` }, { prefix: `/ar`, dir: `rtl` }] as const

/** Runs axe-core over the whole page and returns each violation's rule and the elements it hit. */
async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).analyze()
  return result.violations.map((v) =>
    `${v.id}: ${v.nodes.map((node) => node.target.join(` `)).join(`, `)}`
  )
}

for (const { prefix, dir } of LANGUAGES) {
  test.describe(`in ${prefix || `English`}`, () => {
    test(`the hub lists every comparison with its checked date`, async ({ page }) => {
      await page.goto(`${prefix}/alternatives`)
      await expect(page.locator(`html`)).toHaveAttribute(`dir`, dir)
      await expect(page.getByRole(`heading`, { level: 1 })).toHaveCount(1)
      const items = page.locator(`[data-e2e=alternatives-list] > li`)
      await expect(items).toHaveCount(COMPARISONS.length)
      for (const [index, { slug, checked }] of COMPARISONS.entries()) {
        const item = items.nth(index)
        await expect(item.locator(`a[href="${prefix}/alternatives/${slug}"]`)).toHaveCount(1)
        await expect(item.locator(`time[datetime="${checked}"]`)).toHaveCount(1)
      }
    })

    for (const { slug, name, sources, ...comparison } of COMPARISONS) {
      test(`the ${name} page links every fact to its source and fits a 360 px phone`, async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 })
        await page.goto(`${prefix}/alternatives/${slug}`)
        await expect(page.locator(`html`)).toHaveAttribute(`dir`, dir)
        await expect(page.getByRole(`heading`, { level: 1 })).toHaveCount(1)
        for (const other of comparison.names ?? [name]) {
          await expect(page.locator(`[data-e2e=alternative-answer]`)).toContainText(other)
        }
        // The table, or on a page with several other tools the list under it, links each source.
        const glance = page.locator(`#glance`)
        for (const href of sources) {
          await expect(glance.locator(`a[href="${href}"]`).first(), href).toBeVisible()
        }
        // The table scrolls in its own box; the page itself never scrolls sideways.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          360,
        )
      })
    }

    for (const path of [`/alternatives`, ...COMPARISONS.map((c) => `/alternatives/${c.slug}`)]) {
      for (const scheme of [`light`, `dark`] as const) {
        test.describe(`in the ${scheme} theme`, () => {
          test.use({ colorScheme: scheme })

          test(`axe finds no accessibility problem on ${prefix}${path} in the ${scheme} theme`, async ({ page }) => {
            await page.goto(`${prefix}${path}`)
            // The dark tokens apply once /theme.js marks the root; check the page people see.
            const root = expect(page.locator(`html`))
            await (scheme === `dark` ? root : root.not).toHaveClass(/\bdark\b/)
            expect(await violations(page)).toEqual([])
          })
        })
      }
    }
  })
}

// Through the built server's own routing, which a unit test that calls a handler cannot see.
for (const path of [`/alternatives/ynab`, `/ar/alternatives/nope`]) {
  test(`${path} answers a 404`, async ({ request }) => {
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(404)
  })
}
