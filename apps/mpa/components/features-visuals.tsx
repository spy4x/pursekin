// Seed's own site: see docs/start-a-product.md
import type { JSX } from "preact"
import { WindowFrame } from "@spy4x/preact-ui/window-frame"
import { TerminalText, useSite } from "../use-site.tsx"
import { ArchitectureDiagram } from "./architecture-diagram.tsx"

/** What `deno task deploy` prints: its step labels, without the rsync and Compose output between. */
const DEPLOY_OUTPUT = [
  `$ deno task deploy`,
  `Copying files...`,
  `Copying infra/envs/.env.prod to infra/envs/.env...`,
  `Creating web push keys if missing...`,
  `Starting the app...`,
  `Deploy completed.`,
] as const

/**
 * The services Compose starts on the server whose label is a name alone, the same in every
 * language. The file store and the backups follow them with a translated label.
 */
const SERVICES = [
  `Traefik`,
  `Postgres`,
  `Valkey`,
  `VictoriaMetrics`,
  `VictoriaLogs`,
  `Grafana`,
  `Alertmanager`,
] as const

/**
 * The deploy's output in a terminal, and the services it starts as labels. On a phone a line too
 * long for the box wraps under its own start, indented, instead of running off the edge. From `sm`
 * up every line fits, so the lines stay unwrapped and unindented, as a terminal prints them. Each
 * label keeps its own width as the row wraps.
 */
export function DeployVisual(): JSX.Element {
  const { t } = useSite()
  return (
    <div class="flex flex-col gap-4">
      <WindowFrame
        variant="terminal"
        title={t.t(`HomeQuickStart.terminal`)}
        caption={t.t(`FeatureVisuals.deployCaption`)}
      >
        <TerminalText>
          {DEPLOY_OUTPUT.map((line) => (
            <span
              key={line}
              class="block whitespace-pre-wrap ps-4 -indent-4 sm:whitespace-pre sm:ps-0 sm:indent-0"
            >
              {line}
            </span>
          ))}
        </TerminalText>
      </WindowFrame>
      <ul aria-label={t.t(`FeatureVisuals.services`)} class="flex flex-wrap gap-2">
        {[
          ...SERVICES,
          t.t(`FeatureVisuals.serviceFiles`),
          t.t(`FeatureVisuals.serviceBackups`),
        ].map((service) => (
          <li
            key={service}
            class="rounded-control border border-subtle bg-surface px-2 py-1 font-mono text-sm"
          >
            {service}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Under the deploy section: what the one server runs and who should skip Seed, beside the
 * diagram of Seed's parts. On a phone the diagram follows the text.
 */
export function OneServer(): JSX.Element {
  const { t } = useSite()
  return (
    <div class="grid items-center gap-8 xl:grid-cols-2" data-e2e="one-server">
      <div class="flex flex-col gap-4">
        <p class="text-muted text-pretty">{t.t(`HomeServer.text`)}</p>
        <p class="text-sm text-muted text-pretty">{t.t(`HomeServer.skip`)}</p>
      </div>
      <div class="min-w-0">
        <ArchitectureDiagram />
      </div>
    </div>
  )
}
