/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { exists } from "@std/fs/exists"
import { PUBLISHED_DOCS } from "./docs-list.ts"

/** Every picture a guide draws, as its Markdown writes it. */
const picturesOf = (text: string) =>
  [...text.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)].map(([, alt, src]) => ({ alt, src }))

describe(`the help pages for people who use Pursekin`, () => {
  const help = PUBLISHED_DOCS.find((group) => group.title === `Using Pursekin`)?.docs ?? []

  it(`each draw a picture that the website has, with words for who can't see it`, async () => {
    expect(help).toHaveLength(8)
    for (const { file, text } of help) {
      const pictures = picturesOf(text)
      expect(pictures.length, file).toBeGreaterThan(0)
      for (const { alt, src } of pictures) {
        expect(src, file).toMatch(/^\/shots\/[a-z-]+\.webp$/)
        expect(await exists(new URL(`./static${src}`, import.meta.url)), `${file}: ${src}`)
          .toBe(true)
        expect(alt, `${file}: ${src}`).not.toBe(``)
      }
    }
  })
})
