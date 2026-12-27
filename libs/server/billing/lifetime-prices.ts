/**
 * The provider prices of the lifetime plan. The API and the worker build the payment provider from
 * them (`setup.ts`) and the website reads them to know what it may offer (`apps/mpa/config.ts`), so
 * the website never names a price the checkout would refuse. A price id is public, not a secret.
 *
 * @module
 */
import type { ProductRef } from "@spy4x/billing"
import {
  LIFETIME_LAUNCH_PRODUCT_ID,
  LIFETIME_PRODUCT_ID,
  type Product,
  PRODUCTS,
} from "@domain/billing"

/** The variable that names the provider price of each lifetime product. */
const PRICE_VARIABLES = [
  [LIFETIME_LAUNCH_PRODUCT_ID, "STRIPE_PRICE_PRO_LIFETIME_LAUNCH"],
  [LIFETIME_PRODUCT_ID, "STRIPE_PRICE_PRO_LIFETIME"],
] as const

/**
 * The lifetime products with a price in `env`. A missing or blank variable, as Compose passes one
 * the env file does not name, leaves its product out; the `fake` provider sells both without any.
 */
export function lifetimePrices(
  env: { get(name: string): string | undefined },
  { fake = false } = {},
): ProductRef[] {
  return PRICE_VARIABLES.flatMap(([productId, variable]) => {
    const priceId = env.get(variable)?.trim() || (fake ? `price_fake_${productId}` : undefined)
    return priceId ? [{ productId, priceId }] : []
  })
}

/** The products of the catalog the provider has a price for. */
export function pricedProducts(refs: readonly ProductRef[]): Product[] {
  return PRODUCTS.filter((product) => refs.some((ref) => ref.productId === product.id))
}
