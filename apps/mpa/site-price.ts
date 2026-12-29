import { formatMoney, type MoneyOptions } from "@spy4x/platform/universal/money-core"

/**
 * A price as `language` writes it. A right-to-left price (one `Intl` starts with a right-to-left
 * mark, as Arabic's `8,000 US$`) ends with a left-to-right mark, so the browser keeps a closing
 * symbol beside the Latin letters before it instead of drawing `$US`. A signed one starts with a
 * left-to-right mark too, for its sign: the mark after its number ends that, so the currency stays
 * on the side where an unsigned price has it.
 */
export function sitePrice(
  price: number,
  currency: string,
  language: string,
  options?: MoneyOptions,
): string {
  const text = formatMoney(price, currency, language, options)
  if (!text.startsWith(`\u200f`)) return text
  return `${text.replace(/^\u200f\u200e.*\p{Nd}/u, `$&\u200f`)}\u200e`
}
