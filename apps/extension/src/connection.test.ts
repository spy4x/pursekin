import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { groupIdFrom, serverOrigin } from "./connection.ts"

const ID = `01890a5d-ac96-774b-bcce-b302099a8057`

describe(`groupIdFrom`, () => {
  const read: [string, string, string | null][] = [
    [`a bare id`, ID, ID],
    [`a bare id with spaces around`, `  ${ID} `, ID],
    [`the household's address`, `https://app.pursekin.com/groups/${ID}/settings`, ID],
    [`an address ending in the id`, `https://app.pursekin.com/groups/${ID}`, ID],
    [`an id in another place of an address`, `https://app.pursekin.com/notes/${ID}/`, null],
    [`a word`, `household`, null],
    [`nothing`, ``, null],
  ]
  for (const [what, input, id] of read) {
    it(`reads ${what} as ${id ?? `no id`}`, () => {
      expect(groupIdFrom(input)).toBe(id)
    })
  }
})

describe(`serverOrigin`, () => {
  const read: [string, string, string | null][] = [
    [`an https address`, `https://app.pursekin.com`, `https://app.pursekin.com`],
    [`an address with a path`, `https://money.example.com/groups/x`, `https://money.example.com`],
    [`a host without a scheme`, `money.example.com`, `https://money.example.com`],
    [`a local server`, `http://localhost:8000`, `http://localhost:8000`],
    [`plain http to another host`, `http://money.example.com`, null],
    [`another scheme`, `ftp://money.example.com`, null],
    [`an address with a password in it`, `https://user:pw@money.example.com`, null],
    [`nothing`, ``, null],
  ]
  for (const [what, input, origin] of read) {
    it(`reads ${what} as ${origin ?? `no server`}`, () => {
      expect(serverOrigin(input)).toBe(origin)
    })
  }
})
