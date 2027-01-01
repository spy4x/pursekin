import type { JSX } from "preact"
import { type Language, LANGUAGES } from "@domain/identity"
import { postAddress } from "../blog.ts"
import { localePath } from "../languages.ts"
import { useSite } from "../use-site.tsx"
import type { State } from "../utils.ts"

/** One sentence that sends a reader of a page to a blog post: `link` is the linked part. */
interface PostLine {
  slug: string
  before: string
  link: string
  /** What ends the sentence, for a language without spaces between words; a full stop otherwise. */
  after?: string
}

/**
 * The page addresses that name a blog post, and how. A page in another language has its own
 * line under its own address, such as `/de/for/couples`. The words are not in the `site` catalog,
 * because most posts exist in one language only, and a translated one has its own slug.
 */
export const POST_LINES = {
  "/alternatives": {
    slug: `best-self-hosted-budget-apps`,
    before: `Want to host it yourself? Read about the`,
    link: `best self-hosted budget apps`,
  },
  "/alternatives/ynab-multiple-currencies": {
    slug: `does-ynab-support-multiple-currencies`,
    before: `Staying on YNAB? Read`,
    link: `how to use multiple currencies in YNAB`,
  },
  "/alternatives/actual-budget": {
    slug: `does-ynab-support-multiple-currencies`,
    before: `Staying on Actual Budget with more than one currency? See`,
    link: `how the Actual Budget workaround plays out over a month`,
  },
  "/alternatives/firefly-iii-vs-actual-budget-vs-sure": {
    slug: `best-self-hosted-budget-apps`,
    before: `For a wider list that includes ezBookkeeping, see`,
    link: `the best self-hosted budget apps`,
  },
  "/features/multi-currency": {
    slug: `does-ynab-support-multiple-currencies`,
    before: `From the blog:`,
    link: `does YNAB support multiple currencies?`,
  },
  "/features/budgets": {
    slug: `envelope-vs-zero-based-budgeting`,
    before: `Not sure which method suits you? Compare`,
    link: `envelope budgeting vs zero-based budgeting`,
  },
  "/features/self-hosting": {
    slug: `best-self-hosted-budget-apps`,
    before: `Still choosing what to host? Here you can`,
    link: `compare the best self-hosted budget apps`,
  },
  "/features/telegram-bot": {
    slug: `track-expenses-in-a-telegram-bot`,
    before: `Rather use another bot, or none? Read`,
    link: `how to track expenses in a Telegram bot`,
  },
  "/for/couples": {
    slug: `how-to-split-bills-as-a-couple-based-on-income`,
    before: `Two different salaries? Read`,
    link: `how to split bills as a couple based on income`,
  },
  "/for/expats": {
    slug: `multi-currency-budget-spreadsheet`,
    before: `Prefer a spreadsheet? Take`,
    link: `our free budget template for several currencies`,
  },
  "/de/for/expats": {
    slug: `haushaltsbuch-excel-vorlage-mehrere-waehrungen`,
    before: `Lieber eine Tabelle? Hier ist`,
    link: `eine kostenlose Haushaltsbuch-Vorlage für mehrere Währungen`,
  },
  "/es/for/expats": {
    slug: `plantilla-presupuesto-familiar-varias-monedas`,
    before: `¿Prefieres una hoja de cálculo? Descarga`,
    link: `la plantilla gratis de presupuesto familiar en varias monedas`,
  },
  "/fr/for/expats": {
    slug: `tableau-budget-excel-plusieurs-devises`,
    before: `Vous préférez un tableur ? Voici`,
    link: `un tableau de budget Excel gratuit pour plusieurs devises`,
  },
  "/pt-BR/for/expats": {
    slug: `planilha-de-gastos-em-varias-moedas`,
    before: `Prefere uma planilha? Baixe`,
    link: `o modelo grátis de gastos mensais em várias moedas`,
  },
  "/ja/for/expats": {
    slug: `gaika-taio-kakeibo-template`,
    before: `表計算で管理したい方には、`,
    link: `外貨対応の無料の家計簿テンプレート`,
    after: `をどうぞ。`,
  },
  "/ar/for/expats": {
    slug: `jadwal-almasarif-alshahriya-excel`,
    before: `هل تفضّل جدول Excel؟ إليك`,
    link: `قالبًا مجانيًا للمصاريف الشهرية بعدة عملات`,
  },
  "/zh-CN/for/expats": {
    slug: `duobizhong-jiating-shouzhibiao`,
    before: `更习惯用表格？试试`,
    link: `免费的多币种家庭收支表`,
    after: `。`,
  },
  "/ru/for/expats": {
    slug: `tablica-ucheta-rashodov-v-raznyh-valyutah`,
    before: `Привыкли к таблицам? Возьмите`,
    link: `бесплатный шаблон учёта расходов в разных валютах`,
  },
  "/de/alternatives": {
    slug: `finanzguru-alternative-open-source`,
    before: `Du kommst von einer deutschen App? Lies den Vergleich:`,
    link: `Finanzguru-Alternativen mit Open Source`,
  },
  "/de/for/couples": {
    slug: `kosten-aufteilen-paar-nach-gehalt`,
    before: `Ihr verdient unterschiedlich viel? So könnt ihr`,
    link: `die Kosten als Paar nach Gehalt aufteilen`,
  },
  "/es/for/couples": {
    slug: `como-dividir-los-gastos-en-pareja-segun-ingresos`,
    before: `¿Cobráis distinto? Aquí tenéis`,
    link: `cómo dividir los gastos en pareja según los ingresos`,
  },
  "/fr/for/couples": {
    slug: `comment-partager-les-depenses-en-couple-au-prorata`,
    before: `Deux salaires différents ? Voici`,
    link: `comment partager les dépenses au prorata des revenus`,
  },
  "/pt-BR/for/couples": {
    slug: `como-dividir-as-contas-do-casal-proporcional-a-renda`,
    before: `Salários diferentes? Veja`,
    link: `como dividir as contas do casal de forma proporcional à renda`,
  },
  "/ja/for/couples": {
    slug: `tomobataraki-seikatsuhi-buntan`,
    before: `手取りに差がある二人には、`,
    link: `共働きの生活費を収入の割合で分担する計算方法`,
    after: `をどうぞ。`,
  },
  "/ar/for/couples": {
    slug: `taqsim-almasarif-bayn-alzawjayn`,
    before: `هل يختلف راتباكما؟ إليكما`,
    link: `طريقة تقسيم المصاريف بين الزوجين حسب الدخل`,
  },
  "/zh-CN/for/couples": {
    slug: `qinglv-tongju-feiyong-anshouru-fentan`,
    before: `两个人收入不一样？看看`,
    link: `同居费用怎么按收入比例分摊`,
    after: `。`,
  },
  "/ru/features/budgets": {
    slug: `kak-vesti-semeynyy-byudzhet`,
    before: `Не знаете, какие лимиты поставить? Прочитайте,`,
    link: `как вести семейный бюджет, с таблицей и примером на месяц`,
  },
  "/ru/for/couples": {
    slug: `kak-delit-rashody-po-dohodu`,
    before: `Доходы разные? Посчитайте,`,
    link: `как делить расходы в паре по доходу`,
  },
  "/ru/for/families": {
    slug: `kak-vesti-semeynyy-byudzhet`,
    before: `Начинаете с нуля? Посмотрите,`,
    link: `как вести семейный бюджет в таблице`,
  },
  "/de/alternatives/firefly-iii-vs-actual-budget-vs-sure": {
    slug: `haushaltsbuch-selbst-hosten`,
    before: `Was Strom und Server im Monat kosten, steht hier:`,
    link: `Haushaltsbuch selbst hosten`,
  },
  "/de/features/self-hosting": {
    slug: `haushaltsbuch-selbst-hosten`,
    before: `Du überlegst noch? Hier steht,`,
    link: `was es kostet, ein Haushaltsbuch selbst zu hosten`,
  },
  "/es/features/telegram-bot": {
    slug: `bot-de-telegram-para-gastos`,
    before: `¿Otro bot, o ninguno? Lee`,
    link: `cómo llevar tus gastos con un bot de Telegram`,
  },
  "/fr/features/telegram-bot": {
    slug: `bot-telegram-budget-depenses`,
    before: `Un autre bot, ou aucun ? Voyez`,
    link: `comment suivre son budget avec un bot Telegram`,
  },
  "/pt-BR/features/telegram-bot": {
    slug: `bot-de-gastos-no-telegram`,
    before: `Outro bot, ou nenhum? Leia`,
    link: `como controlar os gastos com um bot no Telegram`,
  },
  "/ja/features/telegram-bot": {
    slug: `telegram-kakeibo-bot`,
    before: `ほかのボットや、ボットなしの方法も知りたい方は、`,
    link: `Telegramのボットで家計簿をつける方法`,
    after: `をどうぞ。`,
  },
  "/de/features/telegram-bot": {
    slug: `ausgaben-tracken-telegram-bot`,
    before: `Lieber ein anderer Bot oder gar keiner? Lies,`,
    link: `wie du Ausgaben mit einem Telegram-Bot trackst`,
  },
  "/ru/features/telegram-bot": {
    slug: `telegram-bot-dlya-ucheta-rashodov`,
    before: `Нужен другой бот или никакой? Прочитайте,`,
    link: `как выбрать телеграм-бота для учёта расходов`,
  },
  "/ar/features/telegram-bot": {
    slug: `tasjil-almasarif-bot-telegram`,
    before: `تفضّل بوتًا آخر، أو لا بوت أصلًا؟ اقرأ`,
    link: `كيف تسجّل المصاريف في بوت تيليجرام`,
  },
  "/zh-CN/features/telegram-bot": {
    slug: `telegram-jizhang-jiqiren`,
    before: `想用别的机器人，或者干脆不用？看看 `,
    link: `Telegram 记账机器人怎么选`,
    after: `。`,
  },
} as const satisfies Readonly<Record<string, PostLine>>

/** A guide's slug in each language. */
type Editions = Readonly<Record<Language, string>>

/** The slugs of a guide whose translations add their language to the slug of its `original`. */
function editions(slug: string, original: Language = `en`): Editions {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      language === original ? slug : `${slug}-${language.toLowerCase()}`,
    ]),
  ) as Record<Language, string>
}

const SELF_HOSTED = editions(`best-self-hosted-budget-apps`)
const YNAB_CURRENCIES = editions(`does-ynab-support-multiple-currencies`)

/**
 * The pages that name a guide by its own title, in every language the site serves, where
 * {@link POST_LINES} has no line for the page. A line in another section than the page's usual one
 * has the section's id in its address, such as `/for/couples#ours-mine-yours`.
 */
const GUIDES: Readonly<Record<string, Editions>> = {
  "/alternatives": SELF_HOSTED,
  "/alternatives/firefly-iii-vs-actual-budget-vs-sure": SELF_HOSTED,
  "/alternatives/actual-budget": SELF_HOSTED,
  "/alternatives/ynab-multiple-currencies": YNAB_CURRENCIES,
  "/alternatives/zenmoney-alternative#moving": editions(`kak-perenesti-dannye-iz-dzen-mani`, `ru`),
  "/features/budgets": editions(`envelope-vs-zero-based-budgeting`),
  "/features/multi-currency": YNAB_CURRENCIES,
  "/features/self-hosting": SELF_HOSTED,
  "/features/transfers": {
    en: `how-to-track-atm-withdrawals-in-a-budget`,
    ru: `kak-vesti-uchet-nalichnyh-deneg`,
    es: `control-de-gastos-en-efectivo-retiros-cajero`,
    de: `haushaltsbuch-bargeld-abheben`,
    "pt-BR": `como-anotar-gastos-em-dinheiro-saque`,
    ar: `tasjil-almasarif-sahb-naqdi`,
    fr: `suivre-depenses-en-especes-retrait-budget`,
    ja: `kakeibo-atm-hikidashi`,
    "zh-CN": `qu-qian-zenme-jizhang`,
  },
  "/for/couples#ours-mine-yours": {
    en: `share-a-budget-without-sharing-every-transaction`,
    ru: `sovmestnyy-byudzhet-i-lichnye-raskhody`,
    es: `como-llevar-las-cuentas-en-pareja-sin-compartirlo-todo`,
    de: `gemeinsames-haushaltsbuch-ohne-alles-zu-teilen`,
    "pt-BR": `como-organizar-as-financas-do-casal-sem-mostrar-tudo`,
    ar: `mizaniyat-alusra-wa-khususiyat-almasarif`,
    fr: `budget-commun-en-couple-sans-tout-montrer`,
    ja: `kakeibo-fufu-kyoyu-betsu-saifu`,
    "zh-CN": `fuqi-jizhang-bu-gongkai-mei-yi-bi`,
  },
}

/** What stands between a label and what it names, where that is not a colon and a space. */
const COLON: Partial<Record<Language, string>> = { fr: `\u00a0: `, ja: `：`, "zh-CN": `：` }

/**
 * The line of the page at `path` ({@link POST_LINES}, else {@link GUIDES}), or nothing: for a page
 * without one, and unless `posts` (`State.blogPosts`, the live posts in the page's own language)
 * holds the post. So a page never links to a post in another language, nor to one the website's
 * blog lacks.
 */
export function PostLine(
  { path, posts }: { path: string; posts: State[`blogPosts`] },
): JSX.Element | null {
  const { language, t } = useSite()
  const line = (POST_LINES as Readonly<Record<string, PostLine>>)[localePath(language, path)]
  const slug = line?.slug ?? GUIDES[path]?.[language]
  const post = posts?.find((post) => post.slug === slug)
  if (!post) return null
  return (
    <p class="text-pretty" data-e2e="post-line">
      {line ? line.before : t.t(`HomeBlog.title`)}
      {line ? (line.after ? `` : ` `) : COLON[language] ?? `: `}
      <a href={postAddress(post)} class="font-medium text-primary underline underline-offset-4">
        {line ? line.link : post.title}
      </a>
      {line && (line.after ?? (line.link.endsWith(`?`) ? `` : `.`))}
    </p>
  )
}
