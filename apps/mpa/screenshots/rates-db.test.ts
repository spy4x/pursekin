import { expect } from "@std/expect"
import { shotsDbOptions, ShotsDbRefusedError } from "./rates-db.ts"

Deno.test("accepts a database on this machine", () => {
  for (const host of [`localhost`, `127.0.0.1`]) {
    expect(shotsDbOptions(`postgres://me:p%40ss@${host}:6000/pursekin`)).toEqual({
      host,
      port: 6000,
      user: `me`,
      password: `p@ss`,
      database: `pursekin`,
    })
  }
})

Deno.test("refuses another machine or an unreadable URL without repeating any of it", () => {
  for (
    const url of [
      `postgres://me:secret@db.example.com:5432/pursekin`,
      `postgres://me:secret@192.0.2.7/pursekin`,
      `postgres://me:secret@localhost,db.example.com/pursekin`,
      `https://me:secret@localhost/pursekin`,
      `me:secret@localhost/pursekin`,
      `postgres://me:secret@[db.example.com/pursekin`,
    ]
  ) {
    let thrown: unknown
    try {
      shotsDbOptions(url)
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(ShotsDbRefusedError)
    expect(String(thrown)).not.toMatch(/secret|example|192\.0|pursekin/)
  }
})

Deno.test("takes the host it checked, whatever the query string names", () => {
  const options = shotsDbOptions(`postgres://me:pw@localhost/pursekin?host=db.example.com`)
  expect(options.host).toBe(`localhost`)
  expect(options.port).toBe(5432)
})
