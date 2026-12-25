/// <reference lib="deno.ns" />
/**
 * The demo video's stack (`media/demo/recipe/stack.ts`): it needs no web push key file in the
 * checkout, and its removal leaves no container of its own behind. No test runs Docker.
 */
import { expect } from "@std/expect"
import { parse } from "@std/yaml"
import { PROJECT, removeLeftovers, videoOverride } from "../media/demo/recipe/stack.ts"

interface Mount {
  source: string
  target: string
  read_only?: boolean
}

interface Service {
  profiles?: string[]
  volumes?: Mount[]
}

Deno.test("every service the video stack starts gets the run's web push keys, mounted as the shared file does", async () => {
  const path = new URL(`../infra/compose/compose.shared.yml`, import.meta.url)
  const { services } = parse(await Deno.readTextFile(path)) as {
    services: Record<string, Service>
  }
  const keys = `infra/configs/vapid.json`
  // The recipe runs with the `admin` profile.
  const binding = Object.entries(services).filter(([, service]) =>
    (!service.profiles || service.profiles.includes(`admin`)) &&
    JSON.stringify(service.volumes ?? []).includes(keys)
  )
  expect(binding.map(([name]) => name).sort()).toEqual([`api`, `worker`])

  const override: Record<string, { volumes: (string | Mount)[] } | undefined> =
    videoOverride(`/work`).services
  for (const [name, service] of binding) {
    const shared = service.volumes!.find((mount) => mount.source?.endsWith(keys))!
    const own = override[name]?.volumes.find((mount): mount is Mount =>
      typeof mount !== `string` && mount.target === shared.target
    )
    expect({ name, source: own?.source, read_only: own?.read_only })
      .toEqual({ name, source: `/work/vapid.json`, read_only: shared.read_only })
  }
})

/**
 * Runs {@link removeLeftovers} against a fake Docker whose successive listings are `looks`, and
 * returns what it did, in order. A command whose subcommand is in `failing` throws.
 */
async function removal(looks: string[][], failing: string[] = []): Promise<string[]> {
  const did: string[] = []
  let look = 0
  await removeLeftovers(
    (cmd) => {
      did.push(cmd[1] === `ps` ? `look` : cmd.join(` `))
      if (failing.includes(cmd[1])) return Promise.reject(new Error(`docker ${cmd[1]} failed`))
      return Promise.resolve(cmd[1] === `ps` ? looks[look++].join(`\n`) : ``)
    },
    () => {
      did.push(`pause`)
      return Promise.resolve()
    },
  )
  return did
}

Deno.test("with no container left, the removal looks twice with a pause and removes nothing", async () => {
  expect(await removal([[], []])).toEqual([`look`, `pause`, `look`])
})

Deno.test("a container compose left behind is removed with its volumes", async () => {
  expect(await removal([[`${PROJECT}-api`], []]))
    .toEqual([`look`, `docker rm -f -v ${PROJECT}-api`, `pause`, `look`])
})

Deno.test("a container Docker finishes creating after the first look is removed too", async () => {
  expect(await removal([[], [`${PROJECT}-api`]]))
    .toEqual([`look`, `pause`, `look`, `docker rm -f -v ${PROJECT}-api`])
})

Deno.test("only containers named after the video stack's project are removed", async () => {
  const others = [`${PROJECT}2-x`, `other`, PROJECT, `old-${PROJECT}-api`, `traefik`]
  expect(await removal([[...others, `${PROJECT}-db`], others]))
    .toEqual([`look`, `docker rm -f -v ${PROJECT}-db`, `pause`, `look`])
})

Deno.test("a failing listing or removal does not throw, so the rest of the stop still runs", async () => {
  expect(await removal([], [`ps`])).toEqual([`look`, `pause`, `look`])
  const left = [`${PROJECT}-api`]
  const rm = `docker rm -f -v ${PROJECT}-api`
  expect(await removal([left, left], [`rm`])).toEqual([`look`, rm, `pause`, `look`, rm])
})
