import { createTokenApiResources } from "../features/token-api-resources.ts"
import { config } from "./config.ts"
import { noteListCursor } from "./note-list-cursor.ts"
import { fillTokenMessages } from "./session-gate.ts"
import { transactionListCursor } from "./transaction-list-cursor.ts"
import { transferListCursor } from "./transfer-list-cursor.ts"

/** The token API's resources for this server's settings: `index.ts` mounts their routes. */
export const tokenApiResources = createTokenApiResources({
  notes: config.notes,
  noteListCursor,
  transactionListCursor,
  transferListCursor,
})

// The buses' gate lets a token send only the messages of the same list.
fillTokenMessages(tokenApiResources)
