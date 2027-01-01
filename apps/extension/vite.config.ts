/// <reference lib="deno.ns" />
import { defineConfig } from "vite"
import { fromFileUrl } from "@std/path"
import deno from "@deno/vite-plugin"
import preact from "@preact/preset-vite"
import tailwindcss from "@tailwindcss/vite"
import { denoModuleIds, npmSpecifiers, preactThemeCss } from "@spy4x/preact-theme/vite"

// The SPA's build (apps/spa/vite.config.ts) explains each line; `public/` holds the manifest, the
// icons and the fonts, copied as they are into `dist/`, the folder Chrome loads.
export default defineConfig({
  plugins: [
    denoModuleIds(),
    npmSpecifiers({ readTextFile: Deno.readTextFile }),
    deno(),
    preact(),
    preactThemeCss(),
    tailwindcss(),
  ],
  resolve: {
    alias: [{
      find: /^@ui\//,
      replacement: fromFileUrl(new URL("../../libs/ui/", import.meta.url)),
    }, {
      find: /^@i18n\//,
      replacement: fromFileUrl(new URL("../../i18n/", import.meta.url)),
    }],
  },
  cacheDir: fromFileUrl(new URL("../../node_modules/.cache/extension/.vite", import.meta.url)),
  // Chrome serves the popup from the extension's own origin, so relative paths reach every file.
  base: `./`,
  build: { rollupOptions: { input: `popup.html` } },
})
