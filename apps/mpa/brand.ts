// Seed's own site: see docs/start-a-product.md
import { h } from "preact"
import { type IconProps, IconWallet } from "@spy4x/preact-icons"
import { PRODUCT_NAME } from "../../libs/domain/brand.ts"

/** The product this website promotes, as every page names it: `PRODUCT_NAME`, defined once. */
export const SITE_NAME = PRODUCT_NAME

/** The product's icon, drawn beside `SITE_NAME` in every brand mark of the website. */
export const SITE_ICON = (props: IconProps) => h(IconWallet, props)

/**
 * Where the source lives: the "View on GitHub" links and the footer point here.
 */
export const REPOSITORY_URL = `https://github.com/spy4x/pursekin`

/** Where a person writes to the people behind the product, such as for a refund. */
export const CONTACT_EMAIL = `hi@pursekin.com`

/** Where a person asks for a copy of their data or for it to be deleted. */
export const PRIVACY_EMAIL = `privacy@pursekin.com`

/** The author's own site: the person behind the product in JSON-LD and the "who builds it" links. */
export const AUTHOR_URL = `https://antonshubin.com`

/** An address of the app as the pictures' browser frames show it, the same in every language. */
export function appAddress(path: string): string {
  return `app.pursekin.com${path}`
}
