/**
 * The entry `server:build` bundles into `dist/server/pdf-worker.js`, the module worker the bundled
 * job worker reads a PDF in. `deno bundle` takes a file, not an import-map name, and this one keeps
 * the library's version in `deno.jsonc` alone.
 */
import "@spy4x/bank-statements/pdf-worker"
