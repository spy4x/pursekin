/**
 * What the popup reads from a shop's page: its visible text, never a cookie or a value the person
 * typed into a form, in a browser DOM (happy-dom).
 */
import { expect } from "@std/expect"
import { afterAll, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { PAGE_TEXT_MAX_CHARS, readVisibleText } from "./page-text.ts"

const window = new Window({ url: `https://shop.example.com/orders/1` })
const own = { document: globalThis.document }

beforeAll(() => {
  Object.assign(globalThis, { document: window.document })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

describe(`readVisibleText`, () => {
  it(`returns the order's text and no cookie, field value or address`, () => {
    window.document.cookie = `session=cookie-secret-1`
    window.document.body.innerHTML = `
      <h1>Order confirmed</h1>
      <p>Bookshop Ltd. Notebook $12.50. Total: $12.50</p>
      <form>
        <input name="card" value="input-secret-2">
        <input type="password" name="password" value="password-secret-3">
        <input type="hidden" name="csrf" value="hidden-secret-4">
        <select name="saved"><option value="select-secret-5" selected>Visa</option></select>
        <textarea name="note">textarea-secret-6</textarea>
      </form>`
    const typed = window.document.querySelector(`input[name="card"]`) as unknown as {
      value: string
    }
    typed.value = `typed-secret-7`

    const text = readVisibleText()

    expect(text).toContain(`Order confirmed`)
    expect(text).toContain(`Total: $12.50`)
    for (
      const secret of [
        `cookie-secret`,
        `input-secret`,
        `password-secret`,
        `hidden-secret`,
        `select-secret`,
        `textarea-secret`,
        `typed-secret`,
        `shop.example.com`,
      ]
    ) expect(text).not.toContain(secret)
  })

  it(`cuts a long page to the first ${PAGE_TEXT_MAX_CHARS} characters`, () => {
    window.document.body.innerHTML = `<p>${`a`.repeat(PAGE_TEXT_MAX_CHARS)}tail</p>`

    const text = readVisibleText()

    expect(text.length).toBe(PAGE_TEXT_MAX_CHARS)
    expect(text).not.toContain(`tail`)
  })
})
