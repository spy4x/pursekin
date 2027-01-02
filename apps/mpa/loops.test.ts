import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import {
  LOOP_FILES,
  LOOP_NAMES,
  LOOP_SIZE,
  loopPosterSrcset,
  loopSources,
  loopThemes,
} from "./loops.ts"

describe(`loopThemes`, () => {
  it(`records realtime in both themes and offline and shortcuts in dark only`, () => {
    expect(loopThemes(`realtime`)).toEqual([`light`, `dark`])
    expect(loopThemes(`offline`)).toEqual([`dark`])
    expect(loopThemes(`shortcuts`)).toEqual([`dark`])
  })
})

describe(`LOOP_FILES`, () => {
  it(`lists the realtime light and dark clips plus dark-only offline and shortcuts clips`, () => {
    for (
      const name of [
        `realtime-loop-light.webm`,
        `realtime-loop-light.mp4`,
        `realtime-loop-dark.webm`,
        `realtime-loop-dark.mp4`,
        `offline-loop-dark.webm`,
        `offline-loop-dark.mp4`,
        `shortcuts-loop-dark.webm`,
        `shortcuts-loop-dark.mp4`,
      ]
    ) {
      expect(LOOP_FILES).toContain(name)
    }
    for (
      const removed of [
        `offline-loop-light.webm`,
        `offline-loop-light.mp4`,
        `shortcuts-loop-light.webm`,
        `shortcuts-loop-light.mp4`,
      ]
    ) {
      expect(LOOP_FILES).not.toContain(removed)
    }
  })

  it(`matches video and poster files present on disk`, async () => {
    for (const file of LOOP_FILES) {
      const stat = await Deno.stat(new URL(`./media/video/${file}`, import.meta.url))
      expect(stat.isFile, file).toBe(true)
    }
    for (const name of LOOP_NAMES) {
      for (const theme of loopThemes(name)) {
        for (const width of [LOOP_SIZE.width, LOOP_SIZE.width * 2]) {
          const poster = `${name}-loop-${theme}-${width}.webp`
          const stat = await Deno.stat(new URL(`./static/video/${poster}`, import.meta.url))
          expect(stat.isFile, poster).toBe(true)
        }
      }
    }
  })
})

describe(`loopSources`, () => {
  it(`defaults to each loop's base theme and honors explicit theme overrides`, () => {
    expect(loopSources(`realtime`).map((s) => s.src)).toEqual([
      `/video/realtime-loop-light.webm`,
      `/video/realtime-loop-light.mp4`,
    ])
    expect(loopSources(`offline`).map((s) => s.src)).toEqual([
      `/video/offline-loop-dark.webm`,
      `/video/offline-loop-dark.mp4`,
    ])
    expect(loopSources(`shortcuts`).map((s) => s.src)).toEqual([
      `/video/shortcuts-loop-dark.webm`,
      `/video/shortcuts-loop-dark.mp4`,
    ])
    expect(loopSources(`realtime`, `dark`).map((s) => s.src)).toEqual([
      `/video/realtime-loop-dark.webm`,
      `/video/realtime-loop-dark.mp4`,
    ])
    expect(loopSources(`offline`, `light`).map((s) => s.src)).toEqual([
      `/video/offline-loop-light.webm`,
      `/video/offline-loop-light.mp4`,
    ])
  })
})

describe(`loopPosterSrcset`, () => {
  it(`defaults to each loop's base theme and honors explicit theme overrides`, () => {
    expect(loopPosterSrcset(`realtime`)).toBe(
      `/video/realtime-loop-light-720.webp 720w, /video/realtime-loop-light-1440.webp 1440w`,
    )
    expect(loopPosterSrcset(`offline`)).toBe(
      `/video/offline-loop-dark-720.webp 720w, /video/offline-loop-dark-1440.webp 1440w`,
    )
    expect(loopPosterSrcset(`shortcuts`)).toBe(
      `/video/shortcuts-loop-dark-720.webp 720w, /video/shortcuts-loop-dark-1440.webp 1440w`,
    )
    expect(loopPosterSrcset(`realtime`, `dark`)).toBe(
      `/video/realtime-loop-dark-720.webp 720w, /video/realtime-loop-dark-1440.webp 1440w`,
    )
    expect(loopPosterSrcset(`shortcuts`, `light`)).toBe(
      `/video/shortcuts-loop-light-720.webp 720w, /video/shortcuts-loop-light-1440.webp 1440w`,
    )
  })
})
