import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { options, type VNode } from "preact"
import { renderToString } from "preact-render-to-string"
import type { LoopVideoProps } from "@spy4x/preact-ui/loop-video"
import { LoopClip } from "../islands/videos.tsx"
import { FeatureLoop } from "./feature-loop.tsx"
import { SiteLanguage } from "../use-site.tsx"

function render(loop: `realtime` | `offline` | `shortcuts`): {
  html: string
  props: LoopVideoProps
} {
  let captured: LoopVideoProps | undefined
  const previous = options.vnode
  options.vnode = (vnode: VNode) => {
    if (vnode.type === LoopClip) captured = vnode.props as unknown as LoopVideoProps
    previous?.(vnode)
  }
  try {
    const html = renderToString(
      <SiteLanguage language="en">
        <FeatureLoop loop={loop} />
      </SiteLanguage>,
    )
    if (!captured) throw new Error(`FeatureLoop did not render LoopClip for ${loop}`)
    return { html, props: captured }
  } finally {
    options.vnode = previous
  }
}

describe(`FeatureLoop`, () => {
  it(`uses the dark poster and sources without a dark media override for offline and shortcuts`, () => {
    for (const loop of [`offline`, `shortcuts`] as const) {
      const { html, props } = render(loop)
      expect(html, `${loop} poster src`).toContain(
        `src="/video/${loop}-loop-dark-720.webp"`,
      )
      expect(html, `${loop} poster srcset`).toContain(
        `srcset="/video/${loop}-loop-dark-720.webp 720w, /video/${loop}-loop-dark-1440.webp 1440w"`,
      )
      expect(html, `${loop} light asset`).not.toContain(`/video/${loop}-loop-light`)
      expect(html, `${loop} dark override`).not.toContain(`prefers-color-scheme: dark`)
      expect(props.poster.dark, `${loop} poster.dark`).toBeUndefined()
      expect(props.sources.map((s) => s.src), `${loop} sources`).toEqual([
        `/video/${loop}-loop-dark.webm`,
        `/video/${loop}-loop-dark.mp4`,
      ])
      expect(props.darkSources, `${loop} darkSources`).toBeUndefined()
    }
  })

  it(`uses the light poster and sources with a dark media override for realtime`, () => {
    const { html, props } = render(`realtime`)
    expect(html).toContain(`src="/video/realtime-loop-light-720.webp"`)
    expect(html).toContain(
      `srcset="/video/realtime-loop-light-720.webp 720w, /video/realtime-loop-light-1440.webp 1440w"`,
    )
    const darkSource = html.match(/<source[^>]*prefers-color-scheme: dark[^>]*>/)?.[0] ?? ``
    expect(darkSource).toContain(`/video/realtime-loop-dark-720.webp 720w`)
    expect(props.poster.dark?.srcset).toBe(
      `/video/realtime-loop-dark-720.webp 720w, /video/realtime-loop-dark-1440.webp 1440w`,
    )
    expect(props.sources.map((s) => s.src)).toEqual([
      `/video/realtime-loop-light.webm`,
      `/video/realtime-loop-light.mp4`,
    ])
    expect(props.darkSources?.map((s) => s.src)).toEqual([
      `/video/realtime-loop-dark.webm`,
      `/video/realtime-loop-dark.mp4`,
    ])
  })
})
