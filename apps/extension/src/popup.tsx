/**
 * The popup's entry: the browser's language, the system's light or dark palette, and the clipper.
 * The language catalogs are the SPA's, one chunk per language.
 *
 * @module
 */
import "./app.css"
import { render } from "preact"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import ui from "@spy4x/preact-ui/i18n/en"
import system from "@spy4x/preact-system/i18n/en"
import signals from "@spy4x/preact-signals/i18n/en"
import charts from "@spy4x/preact-charts/i18n/en"
import rrule from "@spy4x/time/rrule-words/en"
import own from "@i18n/app/en.ts"
import errors from "@i18n/errors/en.ts"
import { LANGUAGES } from "@domain/identity"
import { createLanguages, pickLanguage } from "@platform/i18n.ts"
import { ClipperView } from "./views/clipper-view.tsx"

const languages = createLanguages({
  languages: LANGUAGES,
  english: [ui, system, signals, charts, rrule, own, errors],
  loaders: {
    ru: () => import("../../spa/src/i18n/ru.ts"),
    es: () => import("../../spa/src/i18n/es.ts"),
    de: () => import("../../spa/src/i18n/de.ts"),
    "pt-BR": () => import("../../spa/src/i18n/pt-BR.ts"),
    ar: () => import("../../spa/src/i18n/ar.ts"),
    fr: () => import("../../spa/src/i18n/fr.ts"),
    ja: () => import("../../spa/src/i18n/ja.ts"),
    "zh-CN": () => import("../../spa/src/i18n/zh-CN.ts"),
  },
  root: () => document.documentElement,
})

// An extension page allows no inline script, so the palette is set here rather than in the page.
document.documentElement.classList.toggle(
  `dark`,
  matchMedia(`(prefers-color-scheme: dark)`).matches,
)
await languages.use(pickLanguage(LANGUAGES, null, null, navigator.languages))

render(
  <I18nContext.Provider value={languages.translator.value}>
    <ClipperView />
  </I18nContext.Provider>,
  document.getElementById(`popup`)!,
)
