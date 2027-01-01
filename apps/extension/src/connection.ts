/**
 * What the connect form's text means: the server's origin and the household's id.
 *
 * @module
 */
import { isUuid } from "@spy4x/platform/universal/uuid"

/** The server the connect form starts with. */
export const DEFAULT_SERVER = `https://app.pursekin.com`

/**
 * The household's id from what the person pasted: the id alone, or an address of the app with
 * `/groups/<id>` in its path. `null` for anything else.
 */
export function groupIdFrom(input: string): string | null {
  const text = input.trim()
  const id = isUuid(text) ? text : /\/groups\/([^/?#]+)/.exec(text)?.[1]
  return id && isUuid(id) ? id : null
}

/**
 * The server's origin from a typed address, `https://` when it names none. Only `https:` and a
 * local `http://localhost` are taken, the hosts the manifest may ask permission for; an address
 * with a user or password in it is refused, since the token is the only credential sent.
 */
export function serverOrigin(input: string): string | null {
  const text = input.trim()
  if (text === ``) return null
  const url = URL.parse(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
  if (!url || url.username || url.password) return null
  const allowed = url.protocol === `https:` ||
    (url.protocol === `http:` && url.hostname === `localhost`)
  return allowed ? url.origin : null
}
