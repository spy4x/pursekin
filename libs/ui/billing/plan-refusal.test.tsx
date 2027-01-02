import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import { PlanRefusalNotice } from "./plan-refusal.tsx"
import { SellingContext } from "./selling.ts"

for (const selling of [true, false]) {
  for (const canUpgrade of [true, false]) {
    const viewer = `${canUpgrade ? `owner` : `member`} with selling ${selling ? `on` : `off`}`
    const notice = (limit: number, groupName?: string) =>
      renderToString(
        <SellingContext.Provider value={selling}>
          <PlanRefusalNotice
            groupId="019a0000-0000-7000-8000-000000000001"
            groupName={groupName}
            refusal={{
              code: `PLAN_LIMIT_REACHED`,
              entitlement: `maxRecurringRules`,
              limit,
              canUpgrade,
            }}
          />
        </SellingContext.Provider>,
      )

    it(`shows the repeating entry cap without selling to the ${viewer}`, () => {
      const html = notice(1000, canUpgrade ? `Family` : undefined)
      expect(html).toContain(canUpgrade ? `Family` : `Repeating entry limit reached`)
      expect(html).toContain(`This household can have up to 1,000 repeating entries.`)
      expect(html).not.toMatch(/paid plan|Choose a plan|ask-owner|href=/)
    })

    it(`keeps the zero repeating entry plan refusal for the ${viewer}`, () => {
      const html = notice(0)
      expect(html).toContain(`This group has no paid plan`)
      expect(html.includes(`Choose a plan`)).toBe(selling && canUpgrade)
      expect(html.includes(`href=`)).toBe(selling && canUpgrade)
      expect(html.includes(`ask-owner`)).toBe(selling && !canUpgrade)
    })
  }
}

for (const selling of [true, false]) {
  for (const canUpgrade of [true, false]) {
    const viewer = `${canUpgrade ? `owner` : `member`} with selling ${selling ? `on` : `off`}`
    it(`shows no paid plan for missing aiReads to the ${viewer}`, () => {
      const html = renderToString(
        <SellingContext.Provider value={selling}>
          <PlanRefusalNotice
            groupId="019a0000-0000-7000-8000-000000000001"
            refusal={{
              code: `PLAN_FEATURE_MISSING`,
              entitlement: `aiReads`,
              limit: null,
              canUpgrade,
            }}
          />
        </SellingContext.Provider>,
      )
      expect(html).toContain(`This group has no paid plan`)
      expect(html).toContain(`Choose a plan to start adding.`)
      expect(html.includes(`Open the Billing tab`)).toBe(selling && canUpgrade)
      expect(html.includes(`href=`)).toBe(selling && canUpgrade)
      expect(html.includes(`ask-owner`)).toBe(selling && !canUpgrade)
    })
  }
}

for (
  const [entitlement, things] of [
    [`maxTransactions`, `transactions`],
    [`maxAccounts`, `accounts`],
    [`maxCategories`, `categories`],
  ] as const
) {
  it(`says a file has more ${things} than the plan has room for, apart from a limit used up`, () => {
    const notice = (tooMany: boolean) =>
      renderToString(
        <PlanRefusalNotice
          groupId="019a0000-0000-7000-8000-000000000001"
          groupName="Family"
          refusal={{ code: `PLAN_LIMIT_REACHED`, entitlement, limit: 5, canUpgrade: true }}
          file={{ tooMany }}
        />,
      )
    expect(notice(true)).toContain(`This file has more ${things} than`)
    expect(notice(true)).toContain(`The plan allows up to 5 ${things}. Nothing was imported.`)
    expect(notice(false)).not.toContain(`This file has more`)
  })
}
