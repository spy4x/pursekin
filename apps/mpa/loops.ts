/**
 * The website's feature loops: short silent clips of Pursekin's real app, recorded by
 * `deno task loops` (`screenshots/loops.ts`). The home page's loop is recorded in both themes and
 * follows the page's; the others are recorded in the dark theme only, and shown in both. The
 * clips are in `media/video/` (served by `routes/video/[file].ts` through `video-files.ts`), the
 * posters in `static/video/`.
 */

/** The loops, by the feature each one proves. */
export const LOOP_NAMES = [`realtime`, `offline`, `shortcuts`] as const
export type LoopName = typeof LOOP_NAMES[number]
export type LoopTheme = `light` | `dark`

/** The themes a loop is recorded in: both for the home page's, dark for the rest. */
export function loopThemes(name: LoopName): readonly LoopTheme[] {
  return name === `realtime` ? [`light`, `dark`] : [`dark`]
}

/** The CSS size each loop is drawn and recorded at; the files are twice as wide and tall. */
export const LOOP_SIZE = { width: 720, height: 450 } as const

/** Every clip file of every loop, as the video route lists them. */
export const LOOP_FILES: readonly string[] = LOOP_NAMES.flatMap((name) =>
  loopThemes(name).flatMap((theme) => [
    `${name}-loop-${theme}.webm`,
    `${name}-loop-${theme}.mp4`,
  ])
)

/** The `type` of each clip: AV1 first, for the browsers that play it, then H.264 for the rest. */
const WEBM = `video/webm; codecs="av01.0.08M.08"`
const MP4 = `video/mp4; codecs="avc1.640028"`

/** A loop's clip files in one theme, the preferred one first. */
export function loopSources(
  name: LoopName,
  theme: LoopTheme = loopThemes(name)[0],
): { src: string; type: string }[] {
  return [
    { src: `/video/${name}-loop-${theme}.webm`, type: WEBM },
    { src: `/video/${name}-loop-${theme}.mp4`, type: MP4 },
  ]
}

/** A loop's poster files at 1× and 2× in one theme, for a `srcset`. */
export function loopPosterSrcset(
  name: LoopName,
  theme: LoopTheme = loopThemes(name)[0],
): string {
  return [LOOP_SIZE.width, LOOP_SIZE.width * 2]
    .map((width) => `/video/${name}-loop-${theme}-${width}.webp ${width}w`).join(`, `)
}
