import type { JSX } from "preact"
import { WindowFrame } from "@spy4x/preact-ui/window-frame"
import { LoopClip } from "../islands/videos.tsx"
import { LOOP_SIZE, type LoopName, loopPosterSrcset, loopSources, loopThemes } from "../loops.ts"
import { DARK_MEDIA } from "./shot.tsx"
import { useSite } from "../use-site.tsx"
import { inlineText } from "./inline-text.tsx"

/** The catalog keys of each loop: its short name, the sentence that names the video, its caption. */
const LOOP_KEYS: Record<LoopName, { name: string; title: string; caption: string }> = {
  realtime: {
    name: `Loops.realtimeName`,
    title: `Loops.realtimeTitle`,
    caption: `Loops.realtimeCaption`,
  },
  offline: {
    name: `Loops.offlineName`,
    title: `Loops.offlineTitle`,
    caption: `Loops.offlineCaption`,
  },
  shortcuts: {
    name: `Loops.shortcutsName`,
    title: `Loops.shortcutsTitle`,
    caption: `Loops.shortcutsCaption`,
  },
}

/**
 * A feature loop in a plain frame, with its caption under it. A loop recorded in both themes
 * follows the page's; the others show their dark clip in both. `feature-tiers.tsx` draws the
 * loops beside the features they prove. The pause button sits under the clip, whose every corner
 * shows the app.
 */
export function FeatureLoop(
  { loop, sizes = `(min-width: 1280px) 600px, (min-width: 768px) 672px, 100vw`, caption = true }: {
    loop: LoopName
    sizes?: string
    /** Show the caption under the frame; a card that says the same in its text leaves it out. */
    caption?: boolean
  },
): JSX.Element {
  const { t } = useSite()
  const keys = LOOP_KEYS[loop]
  const themes = loopThemes(loop)
  const base = themes[0]
  const hasDarkOverride = themes.length > 1 && themes.includes(`dark`)
  return (
    <div data-e2e={`loop-${loop}`}>
      <WindowFrame variant="plain" caption={caption ? inlineText(t.t(keys.caption)) : undefined}>
        <LoopClip
          poster={{
            src: `/video/${loop}-loop-${base}-${LOOP_SIZE.width}.webp`,
            srcset: loopPosterSrcset(loop),
            sizes,
            width: LOOP_SIZE.width,
            height: LOOP_SIZE.height,
            dark: hasDarkOverride
              ? { srcset: loopPosterSrcset(loop, `dark`), media: DARK_MEDIA }
              : undefined,
          }}
          sources={loopSources(loop)}
          darkSources={hasDarkOverride ? loopSources(loop, `dark`) : undefined}
          name={t.t(keys.name)}
          title={t.t(keys.title)}
          pauseLabel={t.t(`LoopVideo.pauseLabel`)}
          playLabel={t.t(`LoopVideo.playLabel`)}
          buttonPlacement="below"
        />
      </WindowFrame>
    </div>
  )
}
