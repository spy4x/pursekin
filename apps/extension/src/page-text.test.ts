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

  it(`leaves out every dropdown option, picked or not`, () => {
    window.document.body.innerHTML = `
      <p>Total: EUR 12.50</p>
      <select><option>Visa ending 4242</option><option>1 Home Street</option></select>`

    const text = readVisibleText()

    expect(text).toContain(`Total: EUR 12.50`)
    expect(text).not.toContain(`Visa ending 4242`)
    expect(text).not.toContain(`1 Home Street`)
  })

  it(`leaves out a text area without cutting its text from the rest of the page`, () => {
    window.document.body.innerHTML = `<p>Total: EUR 12.50</p><textarea>1</textarea>`

    expect(readVisibleText().trim()).toBe(`Total: EUR 12.50`)
  })

  it(`leaves out an editable area and keeps one marked as not editable`, () => {
    window.document.body.innerHTML = `
      <p>Total: EUR 12.50</p>
      <div contenteditable>typed-secret-1</div>
      <div contenteditable="true"><b>typed-secret-2</b></div>
      <div contenteditable="plaintext-only">typed-secret-3</div>
      <div contenteditable="false">Order 4711</div>`

    const text = readVisibleText()

    expect(text).toContain(`Total: EUR 12.50`)
    expect(text).toContain(`Order 4711`)
    expect(text).not.toContain(`typed-secret`)
  })

  it(`returns nothing when the page body is editable and reads it when marked not editable`, () => {
    window.document.body.innerHTML = `<p>Private note $12.50</p>`
    try {
      for (const value of [``, `true`, `plaintext-only`]) {
        window.document.body.setAttribute(`contenteditable`, value)
        expect(readVisibleText()).toBe(``)
      }
      window.document.body.setAttribute(`contenteditable`, `false`)
      expect(readVisibleText()).toContain(`Private note $12.50`)
    } finally {
      window.document.body.removeAttribute(`contenteditable`)
    }
  })

  it(`disables transitions while hiding fields and restores the inline style`, () => {
    const inline = `transition: opacity 200ms; color: red`
    const markup = `<p>Total: EUR 12.50</p>` +
      `<select style="${inline}"><option>Visa ending 4242</option></select>` +
      `<textarea>note</textarea><div contenteditable="true">typed-secret</div>`
    window.document.body.innerHTML = markup
    const observed: Array<{ transition: string; transitionPriority: string; display: string }> = []
    Object.defineProperty(window.document.body, `innerText`, {
      configurable: true,
      get: () => {
        for (const el of window.document.body.querySelectorAll(`select, textarea, div`)) {
          const style = (el as unknown as HTMLElement).style
          observed.push({
            transition: style.getPropertyValue(`transition`),
            transitionPriority: style.getPropertyPriority(`transition`),
            display: style.getPropertyValue(`display`),
          })
        }
        return `Total: EUR 12.50`
      },
    })

    try {
      expect(readVisibleText()).toBe(`Total: EUR 12.50`)
    } finally {
      Reflect.deleteProperty(window.document.body, `innerText`)
    }

    expect(observed).toHaveLength(3)
    for (const entry of observed) {
      expect(entry).toEqual({
        transition: `none`,
        transitionPriority: `important`,
        display: `none`,
      })
    }
    expect(window.document.body.innerHTML).toBe(markup)
  })

  const fields = `<select style="color:red;display : block"><option>Visa</option></select>` +
    `<textarea>1</textarea><div contenteditable="true" style="">note</div>`

  it(`leaves every style attribute as it was`, () => {
    window.document.body.innerHTML = fields

    readVisibleText()

    expect(window.document.body.innerHTML).toBe(fields)
  })

  it(`leaves every style attribute as it was when reading the text throws`, () => {
    window.document.body.innerHTML = fields
    Object.defineProperty(window.document.body, `innerText`, {
      configurable: true,
      get: () => {
        throw new Error(`unreadable`)
      },
    })

    try {
      expect(() => readVisibleText()).toThrow(`unreadable`)
    } finally {
      Reflect.deleteProperty(window.document.body, `innerText`)
    }

    expect(window.document.body.innerHTML).toBe(fields)
  })

  it(`cuts a long page to the first ${PAGE_TEXT_MAX_CHARS} characters`, () => {
    window.document.body.innerHTML = `<p>${`a`.repeat(PAGE_TEXT_MAX_CHARS)}tail</p>`

    const text = readVisibleText()

    expect(text.length).toBe(PAGE_TEXT_MAX_CHARS)
    expect(text).not.toContain(`tail`)
  })
})
