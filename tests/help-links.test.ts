/// <reference lib="deno.ns" />
/** The app links only to help pages that the website publishes: the two apps can't import each other. */
import { expect } from "@std/expect"
import { PUBLISHED_DOCS } from "../apps/mpa/docs-list.ts"
import { HELP_SLUGS } from "../apps/spa/src/views/help-href.ts"

Deno.test(`every help page the app links to is published on the website`, () => {
  const published = PUBLISHED_DOCS.flatMap((group) => group.docs.map((doc) => doc.slug))
  for (const slug of Object.values(HELP_SLUGS)) expect(published).toContain(slug)
})
