import {
  ImportCancelCommand,
  ImportCheckQuery,
  ImportCommitCommand,
  ImportCreateCommand,
  ImportGetQuery,
  ImportListQuery,
  ImportMayCreateQuery,
  ImportOptionsCommand,
  ImportUndoCommand,
} from "@domain/imports"
import type { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import {
  createImportCancelHandler,
  createImportCheckHandler,
  createImportCommitHandler,
  createImportCreateHandler,
  createImportGetHandler,
  createImportListHandler,
  createImportMayCreateHandler,
  createImportOptionsHandler,
  createImportUndoHandler,
  type ImportHandlerDependencies,
} from "./handlers.ts"

/** Registers every import command and query on the API's buses. */
export function registerImports(
  commandBus: Pick<CommandBus, "register">,
  queryBus: Pick<QueryBus, "register">,
  dependencies: ImportHandlerDependencies,
): void {
  commandBus.register(ImportCreateCommand, createImportCreateHandler(dependencies))
  commandBus.register(ImportCommitCommand, createImportCommitHandler(dependencies))
  commandBus.register(ImportOptionsCommand, createImportOptionsHandler(dependencies))
  commandBus.register(ImportUndoCommand, createImportUndoHandler(dependencies))
  commandBus.register(ImportCancelCommand, createImportCancelHandler(dependencies))
  queryBus.register(ImportGetQuery, createImportGetHandler(dependencies))
  queryBus.register(ImportMayCreateQuery, createImportMayCreateHandler(dependencies))
  queryBus.register(ImportListQuery, createImportListHandler(dependencies))
  queryBus.register(ImportCheckQuery, createImportCheckHandler(dependencies))
}
