import {
  type ChatClient,
  createChatClient,
  LLM_DEFAULT_TIMEOUT_MS,
  LLM_PRESETS,
} from "@spy4x/integrations/llm"

/** A provider the server may send AI requests to: a preset of the ts-libs chat client. */
export type AiProviderName = keyof typeof LLM_PRESETS

/** The monthly caps of one AI feature: per household, and for the whole server. */
export interface AiCaps {
  perHousehold: number
  server: number
}

/**
 * The server's AI provider, set by the operator in the environment, or `null` when none is set:
 * then no AI feature runs and the server makes no call. Every AI feature shares it, each with its
 * own caps: the household review, the AI read of a statement the import cannot read, the read
 * of a purchase from page text (`clips`), and Ask Pursekin (`ask`).
 */
export interface AiSetup {
  provider: AiProviderName
  /** Custom origin (e.g. `https://llm.example.com`) when `AI_BASE_URL` moves the preset to another origin, else `null`. */
  host: string | null
  /** What screens show as the recipient: the custom host if set, else the preset name. */
  displayProvider: string
  client: ChatClient
  review: AiCaps
  imports: AiCaps
  clips: AiCaps
  ask: AiCaps
}

/** Stable consent/target key distinguishing preset and custom origin (including scheme). */
export function aiTargetKey(ai: { provider: string; host: string | null }): string {
  return ai.host ? `${ai.provider}@${ai.host}` : ai.provider
}

/** The environment variables of the AI provider, by name; docs/settings.md lists them. */
export const AI_ENV = {
  provider: `AI_PROVIDER`,
  baseUrl: `AI_BASE_URL`,
  apiKey: `AI_API_KEY`,
  model: `AI_MODEL`,
  reviewsPerHousehold: `AI_REVIEWS_PER_HOUSEHOLD_MONTH`,
  reviewsServer: `AI_REVIEWS_SERVER_MONTH`,
  importsPerHousehold: `AI_IMPORTS_PER_HOUSEHOLD_MONTH`,
  importsServer: `AI_IMPORTS_SERVER_MONTH`,
  clipsPerHousehold: `AI_CLIPS_PER_HOUSEHOLD_MONTH`,
  clipsServer: `AI_CLIPS_SERVER_MONTH`,
  askPerHousehold: `AI_ASK_PER_HOUSEHOLD_MONTH`,
  askServer: `AI_ASK_SERVER_MONTH`,
} as const

/** The review's caps while their variables are empty. */
export const AI_REVIEW_DEFAULT_CAPS: AiCaps = { perHousehold: 10, server: 500 }

/** The statement read's caps while their variables are empty. */
export const AI_IMPORT_DEFAULT_CAPS: AiCaps = { perHousehold: 20, server: 500 }

/** The caps purchase and entry reads share, while their variables are empty. */
export const AI_CLIP_DEFAULT_CAPS: AiCaps = { perHousehold: 100, server: 1_000 }

/** Ask Pursekin's caps while their variables are empty. */
export const AI_ASK_DEFAULT_CAPS: AiCaps = { perHousehold: 50, server: 1_000 }

/** The largest cap any variable takes. */
const MAX_CAP = 1_000_000

function readCap(
  env: { get(name: string): string | undefined },
  name: string,
  fallback: number,
): number {
  const text = env.get(name)?.trim() ?? ``
  if (text === ``) return fallback
  const cap = /^\d+$/.test(text) ? Number(text) : NaN
  if (!Number.isSafeInteger(cap) || cap > MAX_CAP) {
    throw new Error(`${name} must be a whole number from 0 to ${MAX_CAP}`)
  }
  return cap
}

function isProvider(name: string): name is AiProviderName {
  return Object.hasOwn(LLM_PRESETS, name)
}

function customAiUrl(provider: AiProviderName, rawBaseUrl: string): URL | null {
  if (rawBaseUrl === ``) return null
  let parsed: URL
  try {
    parsed = new URL(rawBaseUrl)
  } catch {
    throw new Error(`${AI_ENV.baseUrl} must be an http or https address without credentials`)
  }
  if (
    (parsed.protocol !== `http:` && parsed.protocol !== `https:`) ||
    parsed.username !== `` ||
    parsed.password !== ``
  ) {
    throw new Error(`${AI_ENV.baseUrl} must be an http or https address without credentials`)
  }
  return parsed.origin === new URL(LLM_PRESETS[provider].baseUrl).origin ? null : parsed
}

/**
 * Returns the host of `rawBaseUrl` when it points at a different origin than the preset's default
 * URL, else `null`. Throws an error naming only `AI_BASE_URL` when the URL is malformed, uses a
 * non-http(s) scheme, or carries credentials.
 */
export function customAiHost(provider: AiProviderName, rawBaseUrl: string): string | null {
  return customAiUrl(provider, rawBaseUrl)?.host ?? null
}

function readPresetName(
  env: { get(name: string): string | undefined },
): AiProviderName | null {
  const provider = env.get(AI_ENV.provider)?.trim() ?? ``
  if (provider === ``) return null
  if (!isProvider(provider)) {
    throw new Error(`${AI_ENV.provider} must be one of ${Object.keys(LLM_PRESETS).join(`, `)}`)
  }
  return provider
}

/**
 * Only the provider's display name from `AI_PROVIDER` and `AI_BASE_URL` (the custom host when set,
 * else the preset), `null` while `AI_PROVIDER` is empty: what the worker reads, so its question for
 * a CSV's columns can say the AI read is on offer. The worker never calls the provider, so it gets
 * no key.
 *
 * @throws Error when the name is not a preset or `AI_BASE_URL` is malformed.
 */
export function readAiProviderName(
  env: { get(name: string): string | undefined },
): string | null {
  const provider = readPresetName(env)
  if (provider === null) return null
  const rawBaseUrl = env.get(AI_ENV.baseUrl)?.trim() ?? ``
  return customAiHost(provider, rawBaseUrl) ?? provider
}

/**
 * The AI provider from the environment, or `null` while `AI_PROVIDER` is empty. `AI_PROVIDER` is
 * a preset (`openai`, `deepseek`, `gemini`, `ollama`); `AI_BASE_URL` moves it to another host,
 * such as Ollama in another container; `AI_MODEL` is required, and `AI_API_KEY` too unless the
 * preset needs none. `fetch` is for tests.
 *
 * @throws Error when a value is missing or malformed. The message names the variable, never its
 * value.
 */
export function readAiSetup(
  env: { get(name: string): string | undefined },
  fetch?: typeof globalThis.fetch,
): AiSetup | null {
  const provider = readPresetName(env)
  if (provider === null) return null
  const preset = LLM_PRESETS[provider]
  const rawBaseUrl = env.get(AI_ENV.baseUrl)?.trim() ?? ``
  const customUrl = customAiUrl(provider, rawBaseUrl)
  const model = env.get(AI_ENV.model)?.trim() ?? ``
  if (model === ``) throw new Error(`${AI_ENV.model} is required when ${AI_ENV.provider} is set`)
  const apiKey = env.get(AI_ENV.apiKey)?.trim() || undefined
  if (apiKey === undefined && preset.keyRequired) {
    throw new Error(`${AI_ENV.apiKey} is required for ${AI_ENV.provider}=${provider}`)
  }
  const baseUrl = rawBaseUrl || preset.baseUrl
  let client: ChatClient
  try {
    client = createChatClient({
      baseUrl: { ...preset, baseUrl },
      apiKey,
      model,
      fetch,
      timeoutMs: LLM_DEFAULT_TIMEOUT_MS,
    })
  } catch {
    throw new Error(
      `${AI_ENV.baseUrl} must be an http or https address without credentials, and ` +
        `${AI_ENV.apiKey} printable ASCII without spaces, sent only over https or to localhost`,
    )
  }
  return {
    provider,
    host: customUrl?.origin ?? null,
    displayProvider: customUrl?.host ?? provider,
    client,
    review: {
      perHousehold: readCap(
        env,
        AI_ENV.reviewsPerHousehold,
        AI_REVIEW_DEFAULT_CAPS.perHousehold,
      ),
      server: readCap(env, AI_ENV.reviewsServer, AI_REVIEW_DEFAULT_CAPS.server),
    },
    imports: {
      perHousehold: readCap(
        env,
        AI_ENV.importsPerHousehold,
        AI_IMPORT_DEFAULT_CAPS.perHousehold,
      ),
      server: readCap(env, AI_ENV.importsServer, AI_IMPORT_DEFAULT_CAPS.server),
    },
    clips: {
      perHousehold: readCap(env, AI_ENV.clipsPerHousehold, AI_CLIP_DEFAULT_CAPS.perHousehold),
      server: readCap(env, AI_ENV.clipsServer, AI_CLIP_DEFAULT_CAPS.server),
    },
    ask: {
      perHousehold: readCap(env, AI_ENV.askPerHousehold, AI_ASK_DEFAULT_CAPS.perHousehold),
      server: readCap(env, AI_ENV.askServer, AI_ASK_DEFAULT_CAPS.server),
    },
  }
}
