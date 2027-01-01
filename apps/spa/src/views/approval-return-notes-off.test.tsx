/**
 * The way back to an app's approval page (`/authorize?…`) in a product whose notes are off:
 * each view that signs a person in keeps the approval return address, just as with notes on.
 * In a browser DOM (happy-dom) over a fake API; `approval-return.test.tsx` covers the full flow
 * with notes on.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { act } from "preact/test-utils"
import { Router } from "wouter-preact"
import { memoryLocation } from "wouter-preact/memory-location"
import { memoryStorage } from "@spy4x/platform/browser/storage"
import { withNext } from "@ui/shell/progressive.tsx"
import { sessionState, type SessionUser } from "../state/session.ts"
import { forgetSentCode } from "../state/sign-in-code.ts"
import { rememberKeep } from "../state/guest.ts"
import { forgetApprovalSignIn } from "../state/approval-return.ts"
import { AuthView } from "./AuthView.tsx"
import { ConfirmSignUpView } from "./ConfirmSignUpView.tsx"
import { KeepView, withKept } from "./GuestViews.tsx"
import { ForgotPasswordView } from "./PasswordResetView.tsx"
import { SignInCodeView } from "./SignInCodeView.tsx"
import { SignUpCodeView } from "./SignUpCodeView.tsx"
import { configureModules } from "../modules.ts"

/** An app's request with everything a careless hop would change: `%26`, `%2F`, `+`, a long state. */
const APPROVAL = `/authorize?client_id=https%3A%2F%2Fapp.example%2Fclient.json` +
  `&redirect_uri=https%3A%2F%2Fapp.example%2Fcb%3Fa%3D1%26b%3D2&scope=notes%3Aread+notes%3Awrite` +
  `&state=${`aB3-_%2F%2B%3D`.repeat(180)}`

const window = new Window({ url: `http://app.localhost/` })
const own = {
  document: globalThis.document,
  FormData: globalThis.FormData,
  getComputedStyle: globalThis.getComputedStyle,
  HTMLElement: globalThis.HTMLElement,
  fetch: globalThis.fetch,
  location: Object.getOwnPropertyDescriptor(globalThis, `location`),
  sessionStorage: Object.getOwnPropertyDescriptor(globalThis, `sessionStorage`),
}
const signedOut = sessionState.value
let tabKept = memoryStorage()
/** Every page load the views asked for, in order. */
let loads: string[] = []
const page = {
  hostname: `app.localhost`,
  protocol: `http:`,
  origin: `http://app.localhost`,
  get href() {
    return `http://app.localhost/`
  },
  set href(to: string) {
    loads.push(to)
  },
  replace: (to: string) => void loads.push(to),
}
let root: HTMLElement

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    FormData: window.FormData,
    getComputedStyle: window.getComputedStyle.bind(window),
    HTMLElement: window.HTMLElement,
  })
  Object.defineProperty(globalThis, `location`, { configurable: true, get: () => page })
  Object.defineProperty(globalThis, `sessionStorage`, {
    configurable: true,
    get: () => tabKept,
  })
})

afterAll(async () => {
  const { location, sessionStorage, ...rest } = own
  Object.assign(globalThis, rest)
  for (const [name, descriptor] of Object.entries({ location, sessionStorage })) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete (globalThis as Record<string, unknown>)[name]
  }
  await window.happyDOM.close()
})

beforeEach(() => {
  sessionState.value = { ...signedOut, isReady: true, user: null, isMfaRequired: false }
  tabKept = memoryStorage()
  loads = []
})

afterEach(async () => {
  await act(() => render(null, root))
  root.remove()
  sessionState.value = signedOut
  globalThis.fetch = own.fetch
  configureModules({})
  forgetApprovalSignIn()
  forgetSentCode()
  forgetSentCode(`sign-up`)
})

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const ACCOUNT = { id: 1, email: `ada@example.com`, guestSince: null } as unknown as SessionUser
const GUEST = { id: 2, email: null, guestSince: `2026-12-01T00:00:00Z` } as unknown as SessionUser

function signedInAs(user: SessionUser): void {
  sessionState.value = { ...sessionState.value, user }
}

/** Opens `view` at `path` over an API that answers `answers` by `<method> <path>`, else `{}`. */
async function open(
  view: VNode,
  path: string,
  answers: Record<string, () => Response> = {},
): Promise<string[]> {
  globalThis.fetch = ((input: string, init?: RequestInit) => {
    const at = new URL(input, `http://app.localhost`).pathname
    return Promise.resolve(answers[`${init?.method ?? `GET`} ${at}`]?.() ?? Response.json({}))
  }) as typeof fetch
  const { hook, history } = memoryLocation({ path, record: true })
  root = document.createElement(`div`)
  document.body.append(root)
  await act(() => render(<Router hook={hook}>{view}</Router>, root))
  await act(settle)
  return history
}

const find = (selector: string) => {
  const found = root.querySelector<HTMLElement>(selector)
  if (!found) throw new Error(`no ${selector} in ${root.textContent}`)
  return found
}

async function type(selector: string, value: string): Promise<void> {
  const field = find(selector) as HTMLInputElement
  field.value = value
  await act(async () => {
    field.dispatchEvent(new window.Event(`input`, { bubbles: true }) as unknown as Event)
    await settle()
  })
  await act(settle)
}

async function submit(selector: string): Promise<void> {
  const form = find(selector).closest(`form`)!
  await act(async () => {
    form.dispatchEvent(
      new window.SubmitEvent(`submit`, { bubbles: true, cancelable: true }) as unknown as Event,
    )
    await settle()
  })
  await act(settle)
}

async function press(selector: string): Promise<void> {
  await act(async () => {
    find(selector).dispatchEvent(
      new window.MouseEvent(`click`, { bubbles: true, cancelable: true }) as unknown as Event,
    )
    await settle()
  })
  await act(settle)
}

const links = () =>
  [...root.querySelectorAll<HTMLAnchorElement>(`a[href]`)].map((link) => link.getAttribute(`href`))
const waiting = (email: string | null) => () => Response.json({ email })
const pendingSignUp = () => Response.json({ pending: { email: `ada@example.com` } })

describe(`an app's approval with the notes off`, () => {
  beforeEach(() => configureModules({ notes: false }))

  const views: [string, () => VNode][] = [
    [`/sign-in`, () => <AuthView screen="sign-in" />],
    [`/sign-up`, () => <AuthView screen="sign-up" />],
    [`/sign-in/code`, () => <SignInCodeView />],
    [`/sign-up/code`, () => <SignUpCodeView />],
    [`/forgot-password`, () => <ForgotPasswordView />],
    [`/sign-up/confirm`, () => <ConfirmSignUpView />],
  ]
  for (const [path, view] of views) {
    it(`keeps the approval address on ${path}, signed out and signed in`, async () => {
      const redirectsOnSession = path !== `/forgot-password` && path !== `/sign-up/confirm`
      for (const user of [null, ACCOUNT]) {
        forgetApprovalSignIn()
        tabKept = memoryStorage()
        loads = []
        sessionState.value = { ...sessionState.value, user }
        await open(view(), withNext(path, APPROVAL), {
          "GET /api/auth/password/sign-up": () =>
            path === `/sign-up/code` && user === null
              ? Response.json({ pending: null })
              : pendingSignUp(),
        })
        if (user !== null && redirectsOnSession) {
          expect(loads).toEqual([APPROVAL])
        } else {
          expect(
            links().some((link) =>
              link?.includes(encodeURIComponent(APPROVAL)) ||
              link === APPROVAL
            ),
          ).toBe(true)
          expect(loads).toEqual([])
        }
        await act(() => render(null, root))
        root.remove()
      }
    })
  }

  it(`signs in to the approval page, and still to any other page asked for`, async () => {
    for (const [next, landing] of [[APPROVAL, APPROVAL], [`/invite/abc`, `/invite/abc`]]) {
      loads = []
      sessionState.value = { ...sessionState.value, user: null }
      await open(<AuthView screen="sign-in" />, withNext(`/sign-in`, next), {
        "POST /api/auth/password/check": () => Response.json(ACCOUNT),
      })
      await type(`input[name=login]`, `ada@example.com`)
      await type(`input[name=password]`, `Passw0rd!`)
      await submit(`input[name=login]`)
      expect(loads).toEqual([landing])
      await act(() => render(null, root))
      root.remove()
    }
  })

  it(`keeps the approval inside the /keep address a guest's e-mail step carries`, async () => {
    signedInAs(GUEST)
    const history = await open(<SignUpCodeView />, withNext(`/sign-up/code`, withKept(APPROVAL)), {
      "GET /api/auth/password/sign-up": pendingSignUp,
      "POST /api/auth/password/sign-up/verify": () => Response.json(ACCOUNT),
    })
    await type(`[data-e2e=mailed-code-step-code]`, `Ab3_-x9Z`)
    expect(history.at(-1)).toBe(withKept(APPROVAL))
    expect(loads).toEqual([])
  })

  it(`keeps the approval when a guest's address belongs to another account, on both code pages`, async () => {
    const taken = () => Response.json({ guestTaken: true })
    const pages: [string, () => VNode][] = [
      [`/sign-up/code`, () => <SignUpCodeView />],
      [`/sign-in/code`, () => <SignInCodeView />],
    ]
    for (const [path, view] of pages) {
      signedInAs(GUEST)
      const history = await open(view(), withNext(path, withKept(APPROVAL)), {
        "GET /api/auth/password/sign-up": pendingSignUp,
        "POST /api/auth/password/sign-up/verify": taken,
        "GET /api/auth/code": waiting(`ada@example.com`),
        "POST /api/auth/code/verify": taken,
      })
      await type(`[data-e2e=mailed-code-step-code]`, `Ab3_-x9Z`)
      expect(history.at(-1)).toBe(withNext(`/keep/taken`, APPROVAL))
      await act(() => render(null, root))
      root.remove()
    }
  })

  it(`opens the approval from "Done" on /keep, from the address or kept for a provider`, async () => {
    for (const kept of [false, true]) {
      loads = []
      signedInAs(ACCOUNT)
      if (kept) rememberKeep({ method: `google`, next: APPROVAL })
      const path = kept ? `/keep?oauth=kept` : withKept(APPROVAL)
      await open(<KeepView />, path)
      await press(`[data-e2e=keep-done-button]`)
      expect(loads).toEqual([APPROVAL])
      await act(() => render(null, root))
      root.remove()
    }
  })
})
