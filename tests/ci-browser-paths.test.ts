/// <reference lib="deno.ns" />
/**
 * Holds which of Woodpecker and GitHub runs the browser steps of `.woodpecker/ci-browser.yml`.
 */

import { expect } from "@std/expect"
import { fromFileUrl } from "@std/path"
import { parse } from "@std/yaml"
import { GITHUB_BROWSER_REPO, stages, type Step } from "./woodpecker-when.ts"

const WORKFLOW = fromFileUrl(new URL("../.woodpecker/ci-browser.yml", import.meta.url))

const browserSteps = async () =>
  (parse(await Deno.readTextFile(WORKFLOW)) as { steps: Record<string, Step> }).steps

Deno.test("in Pursekin's repository Woodpecker leaves a pull request's browser and e2e-smoke to GitHub, and in another it runs them", async () => {
  const steps = await browserSteps()
  const file = `apps/mpa/a.ts`
  for (const event of [`pull_request`, `pull_request_metadata`]) {
    expect(stages({ steps }, event, `main`, [file], GITHUB_BROWSER_REPO).flat().sort())
      .toEqual([`lighthouse`, `ready`])
    expect(stages({ steps }, event, `main`, [file]).flat().sort())
      .toEqual([`browser`, `e2e-smoke`, `lighthouse`, `ready`])
  }
  for (const event of [`tag`, `cron`]) {
    const ran = (repo: string) => stages({ steps }, event, `main`, [], repo)
    expect(ran(GITHUB_BROWSER_REPO)).toEqual(ran(`owner/product`))
    expect(ran(GITHUB_BROWSER_REPO).flat()).toContain(event === `tag` ? `e2e-smoke` : `browser`)
  }
})
