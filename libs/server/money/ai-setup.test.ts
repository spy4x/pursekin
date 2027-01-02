import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import {
  AI_ASK_DEFAULT_CAPS,
  AI_CLIP_DEFAULT_CAPS,
  AI_IMPORT_DEFAULT_CAPS,
  AI_REVIEW_DEFAULT_CAPS,
  aiTargetKey,
  readAiProviderName,
  readAiSetup,
} from "./ai-setup.ts"

const SECRET = "test-test-test"

function env(values: Record<string, string>) {
  return { get: (name: string) => values[name] }
}

/** The message `readAiSetup` throws for `values`, or `null` when it does not throw. */
function refusal(values: Record<string, string>): string | null {
  try {
    readAiSetup(env(values))
    return null
  } catch (error) {
    return (error as Error).message
  }
}

describe("the AI provider from the environment", () => {
  it("is off while AI_PROVIDER is empty, whatever else is set", () => {
    expect(readAiSetup(env({}))).toBeNull()
    expect(readAiSetup(env({ AI_PROVIDER: " ", AI_API_KEY: SECRET, AI_MODEL: "m" }))).toBeNull()
  })

  it("reads a preset with its model and key, and the default caps", () => {
    const setup = readAiSetup(
      env({ AI_PROVIDER: "deepseek", AI_API_KEY: SECRET, AI_MODEL: "deepseek-chat" }),
    )
    expect(setup?.provider).toBe("deepseek")
    expect(setup?.host).toBeNull()
    expect(setup?.displayProvider).toBe("deepseek")
    expect(setup?.review).toEqual(AI_REVIEW_DEFAULT_CAPS)
    expect(AI_REVIEW_DEFAULT_CAPS).toEqual({ perHousehold: 10, server: 500 })
  })

  it("treats a same-origin AI_BASE_URL as the preset itself", () => {
    const setup = readAiSetup(env({
      AI_PROVIDER: "deepseek",
      AI_API_KEY: SECRET,
      AI_MODEL: "deepseek-chat",
      AI_BASE_URL: "https://api.deepseek.com/v1",
    }))
    expect(setup?.host).toBeNull()
    expect(setup?.displayProvider).toBe("deepseek")
    expect(readAiProviderName(env({
      AI_PROVIDER: "deepseek",
      AI_BASE_URL: "https://api.deepseek.com/v1",
    }))).toBe("deepseek")
  })

  it("takes Ollama without a key, on the origin AI_BASE_URL names", () => {
    const setup = readAiSetup(
      env({ AI_PROVIDER: "ollama", AI_MODEL: "llama3", AI_BASE_URL: "http://ollama:11434/v1" }),
    )
    expect(setup?.provider).toBe("ollama")
    expect(setup?.host).toBe("http://ollama:11434")
    expect(setup?.displayProvider).toBe("ollama:11434")
  })

  it("distinguishes https from http on the same custom host while keeping the display host", () => {
    const tls = readAiSetup(
      env({
        AI_PROVIDER: "ollama",
        AI_MODEL: "llama3",
        AI_BASE_URL: "https://llm.example.com/v1",
      }),
    )
    const plain = readAiSetup(
      env({
        AI_PROVIDER: "ollama",
        AI_MODEL: "llama3",
        AI_BASE_URL: "http://llm.example.com/v1",
      }),
    )
    expect(tls?.host).toBe("https://llm.example.com")
    expect(plain?.host).toBe("http://llm.example.com")
    expect(tls?.displayProvider).toBe("llm.example.com")
    expect(plain?.displayProvider).toBe("llm.example.com")
    expect(aiTargetKey(tls!)).toBe("ollama@https://llm.example.com")
    expect(aiTargetKey(plain!)).toBe("ollama@http://llm.example.com")
  })

  it("exposes IPv6 and custom ports verbatim in displayProvider and with scheme in host", () => {
    const setup = readAiSetup(
      env({ AI_PROVIDER: "ollama", AI_MODEL: "llama3", AI_BASE_URL: "http://[::1]:11434/v1" }),
    )
    expect(setup?.host).toBe("http://[::1]:11434")
    expect(setup?.displayProvider).toBe("[::1]:11434")
    expect(readAiProviderName(env({
      AI_PROVIDER: "ollama",
      AI_BASE_URL: "http://[::1]:11434/v1",
    }))).toBe("[::1]:11434")
  })

  it("reads both caps, zero included", () => {
    const setup = readAiSetup(env({
      AI_PROVIDER: "openai",
      AI_API_KEY: SECRET,
      AI_MODEL: "gpt-4o-mini",
      AI_REVIEWS_PER_HOUSEHOLD_MONTH: "3",
      AI_REVIEWS_SERVER_MONTH: "0",
    }))
    expect(setup?.review).toEqual({ perHousehold: 3, server: 0 })
  })

  it("reads the statement read caps, 20 per household and 500 for the server by default", () => {
    const base = { AI_PROVIDER: "deepseek", AI_API_KEY: SECRET, AI_MODEL: "deepseek-chat" }
    expect(readAiSetup(env(base))?.imports).toEqual(AI_IMPORT_DEFAULT_CAPS)
    expect(AI_IMPORT_DEFAULT_CAPS).toEqual({ perHousehold: 20, server: 500 })
    const setup = readAiSetup(env({
      ...base,
      AI_IMPORTS_PER_HOUSEHOLD_MONTH: " 0 ",
      AI_IMPORTS_SERVER_MONTH: "7",
      AI_REVIEWS_PER_HOUSEHOLD_MONTH: "3",
    }))
    expect(setup?.imports).toEqual({ perHousehold: 0, server: 7 })
    expect(setup?.review).toEqual({ perHousehold: 3, server: 500 })
  })

  it("reads the purchase read caps, 100 per household and 1000 for the server by default", () => {
    const base = { AI_PROVIDER: "deepseek", AI_API_KEY: SECRET, AI_MODEL: "deepseek-chat" }
    expect(readAiSetup(env(base))?.clips).toEqual(AI_CLIP_DEFAULT_CAPS)
    expect(AI_CLIP_DEFAULT_CAPS).toEqual({ perHousehold: 100, server: 1_000 })
    const setup = readAiSetup(env({
      ...base,
      AI_CLIPS_PER_HOUSEHOLD_MONTH: " 0 ",
      AI_CLIPS_SERVER_MONTH: "7",
      AI_IMPORTS_PER_HOUSEHOLD_MONTH: "3",
    }))
    expect(setup?.clips).toEqual({ perHousehold: 0, server: 7 })
    expect(setup?.imports).toEqual({ perHousehold: 3, server: 500 })
  })

  it("reads the Ask Pursekin caps, 50 per household and 1000 for the server by default", () => {
    const base = { AI_PROVIDER: "deepseek", AI_API_KEY: SECRET, AI_MODEL: "deepseek-chat" }
    expect(readAiSetup(env(base))?.ask).toEqual(AI_ASK_DEFAULT_CAPS)
    expect(AI_ASK_DEFAULT_CAPS).toEqual({ perHousehold: 50, server: 1_000 })
    const setup = readAiSetup(env({
      ...base,
      AI_ASK_PER_HOUSEHOLD_MONTH: " 0 ",
      AI_ASK_SERVER_MONTH: "9",
    }))
    expect(setup?.ask).toEqual({ perHousehold: 0, server: 9 })
  })

  it("refuses an unknown provider, a missing model or key, and a malformed cap, naming only the variable", () => {
    const base = { AI_PROVIDER: "gemini", AI_API_KEY: SECRET, AI_MODEL: "gemini-2.0-flash" }
    const cases: [Record<string, string>, string][] = [
      [{ ...base, AI_PROVIDER: "anthropic" }, "AI_PROVIDER"],
      [{ ...base, AI_MODEL: "" }, "AI_MODEL"],
      [{ ...base, AI_API_KEY: "" }, "AI_API_KEY"],
      [{ ...base, AI_REVIEWS_PER_HOUSEHOLD_MONTH: "-1" }, "AI_REVIEWS_PER_HOUSEHOLD_MONTH"],
      [{ ...base, AI_REVIEWS_SERVER_MONTH: "lots" }, "AI_REVIEWS_SERVER_MONTH"],
      [{ ...base, AI_REVIEWS_SERVER_MONTH: "1000001" }, "AI_REVIEWS_SERVER_MONTH"],
      [{ ...base, AI_IMPORTS_PER_HOUSEHOLD_MONTH: "2.5" }, "AI_IMPORTS_PER_HOUSEHOLD_MONTH"],
      [{ ...base, AI_IMPORTS_SERVER_MONTH: "-3" }, "AI_IMPORTS_SERVER_MONTH"],
      [{ ...base, AI_CLIPS_PER_HOUSEHOLD_MONTH: "x" }, "AI_CLIPS_PER_HOUSEHOLD_MONTH"],
      [{ ...base, AI_CLIPS_SERVER_MONTH: "1000001" }, "AI_CLIPS_SERVER_MONTH"],
      [{ ...base, AI_ASK_PER_HOUSEHOLD_MONTH: "-1" }, "AI_ASK_PER_HOUSEHOLD_MONTH"],
      [{ ...base, AI_ASK_SERVER_MONTH: "1000001" }, "AI_ASK_SERVER_MONTH"],
    ]
    for (const [values, variable] of cases) {
      const message = refusal(values)
      expect(message).toContain(variable)
      expect(message).not.toContain(SECRET)
    }
  })

  it("gives the worker the custom host when AI_BASE_URL differs, else the preset", () => {
    expect(readAiProviderName(env({ AI_PROVIDER: " " }))).toBeNull()
    expect(readAiProviderName(env({ AI_PROVIDER: "deepseek" }))).toBe("deepseek")
    expect(readAiProviderName(env({
      AI_PROVIDER: "deepseek",
      AI_BASE_URL: "https://llm.example.com/v1",
    }))).toBe("llm.example.com")
    expect(() => readAiProviderName(env({ AI_PROVIDER: "mystery" }))).toThrow("AI_PROVIDER")
    for (const bad of ["not-a-url", "ftp://llm.example.com", "https://user:pass@llm.example.com"]) {
      let message = ""
      try {
        readAiProviderName(env({ AI_PROVIDER: "deepseek", AI_BASE_URL: bad }))
      } catch (error) {
        message = (error as Error).message
      }
      expect(message).toContain("AI_BASE_URL")
      expect(message).not.toContain(bad)
      expect(message).not.toContain("pass")
    }
  })

  it("refuses to send a key over plain http to another host, without printing the key", () => {
    const message = refusal({
      AI_PROVIDER: "openai",
      AI_API_KEY: SECRET,
      AI_MODEL: "gpt-4o-mini",
      AI_BASE_URL: "http://llm.example.com/v1",
    })
    expect(message).toContain("AI_BASE_URL")
    expect(message).not.toContain(SECRET)
  })
})
