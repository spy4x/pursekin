import { createFormatters, type Formatters } from "@spy4x/time/format"

/**
 * How the website writes a date and a number in `language`, in UTC, so the server's own locale and
 * zone never change what a page says. English is British English, like its prose: `16 Oct 2026`.
 */
export function siteFormat(language: string): Formatters {
  let format = SITE_FORMATS.get(language)
  if (!format) {
    format = createFormatters({ locale: language === `en` ? `en-GB` : language, timeZone: `UTC` })
    SITE_FORMATS.set(language, format)
  }
  return format
}

const SITE_FORMATS = new Map<string, Formatters>()
