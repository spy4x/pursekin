# Background jobs

A job is work the server does outside a request: send an email, sync a count, clean up old rows.
Each run is a row in `outbox_events` with `aggregate_type = 'job'`, written in the same transaction
as the change that needs it, so a crash never loses one and a rollback never sends one. The worker
(`apps/worker`) claims rows whose time has come and runs their handler. Operators see every run in
the admin's Jobs module.

## Lanes

The worker runs four outbox processors side by side, and each runs one row at a time. Image
processing, about ten seconds a phone photo, has a lane of its own, and so has long work: a whole
mailing list, a person's whole data, an import file, a nightly sweep. Web pushes have one too, since
they wait for push services outside our control. Every other job and every group change shares the
main lane. So a batch of photos, weekly digests or a slow push service never holds a sign-in code or
a reset mail back. `SLOW_JOB_KINDS` and `BULK_JOB_KINDS` (`libs/server/jobs/registry.ts`) list the
kinds of the first two, and `OUTBOX_LANES` (`libs/server/jobs/wiring.ts`) gives each kind to exactly
one lane.

| Lane  | Kinds                                                                                  |
| ----- | -------------------------------------------------------------------------------------- |
| Image | `files.image-process`, `files.image-widths` (`SLOW_JOB_KINDS`)                          |
| Bulk  | the newsletter send, weekly digest mail, the data export build, the import read and commit, the blog share-results read and the one-off `blog.share-read`, the blog video send, the referral rewards and the outbox clean-up (`BULK_JOB_KINDS`) |
| Push  | `push.notification`                                                                    |
| Main  | every other job, and every group change                                                |

The bulk jobs run one at a time among themselves, so an import's read still comes before its
commit. A new job that takes seconds belongs in `SLOW_JOB_KINDS` if it processes images, and
otherwise in `BULK_JOB_KINDS`.

A push job sends to all of the person's devices at the same time and ends after 5 seconds at most,
whether or not each push service answered. At most 3 pushes wait for one person, so everybody's
pushes get their turn ([more](aggregate-extras.md#tell-a-person-in-their-inbox)).

## Add a job

1. Write the handler in `libs/server/jobs/<name>.ts`. It gets the row's `aggregateId`, the id of
   the row it is about, and reads everything else from the database: a job row carries no payload.
   Export the kind as a constant, such as `INVOICE_MAIL_JOB = "billing.invoice-mail"`.
2. Add one `defineJob` to `JOBS` in `libs/server/jobs/registry.ts`:

   ```ts
   defineJob({
     kind: INVOICE_MAIL_JOB,
     label: `Invoice email`, // what the admin's Jobs module shows
     sendsMail: true, // the admin asks before running it again or now
     about: { userIn: `invoices` }, // optional: links the run to the person
     handler: (deps) => invoiceMailJob(deps),
   })
   ```

   `about` names a table whose `id` is the job's `aggregateId` and that has a `user_id` column, or
   `{ group: true }` when the `aggregateId` is a group's id, or `{ image: true }` when it is an
   `images` row's id, which links the run to the catalog item the photo belongs to. `cannotCancel`
   (why, and what to do instead) hides Cancel for a kind whose own page stops it. The worker
   refuses to start with two jobs of one kind or an invalid definition. A job that takes seconds
   also goes in `SLOW_JOB_KINDS` (images) or `BULK_JOB_KINDS` ([Lanes](#lanes)).
3. Queue it with `enqueueJob` where the change happens (below).
4. Test the handler next to it, and add the kind to `libs/server/jobs/registry.test.ts` if the test
   lists kinds.

## Queue a run

`enqueueJob(sql, kind, aboutId, when)` from `libs/server/jobs/jobs.ts` writes one row and returns
its id. Pass the transaction of the change:

```ts
await sql.begin(async (tx) => {
  await tx`INSERT INTO invoices (id, user_id) VALUES (${invoiceId}, ${userId})`
  await enqueueJob(tx, INVOICE_MAIL_JOB, invoiceId, { inMs: 0 }) // now
})
```

- **Now:** `{ inMs: 0 }`.
- **Later:** `{ inMs: 15 * 60_000 }`, or `{ at: new Date("2026-12-01T09:00:00Z") }` for a time.

Every job queued during an API request records that request's id in `outbox_events.request_id`,
whatever its kind: the API installs the source once (`traceJobsFrom`), and a job queued outside a
request (the worker, a cron tick) records none. The worker runs each job with a logger
(`deps.log`) whose lines carry `requestId`, `jobId` and `kind`, and writes a job's failed-attempt
lines through it, so one query on the request id from an error body finds them. A job's other
lines go through it too: those it writes to `mail.log` (plain text, whose `error: `, `warn: ` or
`warning: ` prefix sets the level and is dropped) and the nightly cleanup's. The worker's own
`mail.log` outside a job run is still plain text
([#2285](https://github.com/spy4x/seed/issues/2285)).

A mail job queued by a request also takes the request's trace, `requestTrace()`
(`apps/api/services/request-trace.ts`), as a fifth argument. The row keeps the request's id and
the client's address, written with the row in one transaction, and every mail the run sends
carries both: the SMTP sender puts the id in an `X-Request-Id` header and logs one line per send.
So one entry in the mail server's log leads to the API's log line of the request that caused it.
The nightly cleanup removes processed rows after `OUTBOX_RETENTION_DAYS` (7); on a row it keeps,
such as a job that failed for good, it clears the address after the same time and keeps the request
id. A job queued with no trace sends with a request id the sender makes. The API makes every request
id itself and ignores a client's `X-Request-Id` (`apps/api/app.ts`), so a caller cannot give many
sends one id.

## Repeat a job

Give the definition a `repeat`:

- `{ cron: "0 3 * * *" }` runs on a cron schedule in UTC: five fields (minute, hour, day of month,
  month, day of week) or an alias such as `@daily` (`@spy4x/time/cron`). `defineJob` refuses an
  expression it cannot read. The admin shows it in words, such as "Every day at 03:00 UTC".
- `{ everyMs: 60 * 60_000 }` runs every hour, the first run at once.

The worker writes the first run when it starts (`startRepeatingJobs`), once per kind: a cron job at
its next matching minute. After each run, whether it succeeded or was given up, it writes the next
one. So a repeating job has one waiting row at a time. The nightly cleanup (`outbox.cleanup`) runs
at `0 3 * * *`, the gift endings (`billing.gift-endings`,
[billing-operator.md](billing-operator.md#give-a-paid-plan-free)) at `30 3 * * *`, the blog's
sharing results read (`blog.share-results`, [blog.md](blog.md#sharing-results)) at `17 * * * *`, the
referral rewards (`billing.referral-rewards`, [billing.md](billing.md#referrals)) at `41 * * * *`,
and the weekly digest's queue (`notifications.weekly-digest-schedule`,
[weekly-digest.md](weekly-digest.md)) at `5 * * * *`. The repeating entries
(`recurring.make-entries`, `libs/server/jobs/recurring-entries.ts`) run every hour: each run makes
the entries of repeating rules whose day has begun in their household's time zone, at most 100 per
household, as the rule's author. A unique key on the rule and the date prevents duplicates.
A rule whose author can no longer write, or whose account or category is archived, is paused with
its reason, and a read-only or full household writes nothing that run; the missed dates are made
once the cause is gone. If an editor saves a rule paused because its author cannot write, the
editor becomes its author and reminders resume. The job skips missed dates through the day of
the save in the household's time zone. A missing rate is logged and retried the next hour.
When a run catches up on past dates, it sends one `recurring.caught_up` notification per live
household member with the count and date range, linking to `/transactions`.
Only an unexpected error fails the run. The bill reminders (`recurring.bill-reminders`,
`libs/server/jobs/bill-reminders.ts`) run at `15 * * * *`: a member who chose a lead of 0, 1, 3 or 7
days gets an inbox notification and a web push for each date, from the household's today through
that many days ahead, on which a live, unpaused expense rule falls, unless that date is skipped. So
a rule added late, or a run missed while the worker was down, still gets its reminder up to the day
it is due, and the notification names the days really left. A household's reminders go out in the
first run once its local hour is 9 or later (`BILL_REMINDER_HOUR`), never at midnight. A unique
key on member, rule and date makes a rerun send nothing twice, and the nightly cleanup removes the
keys of dates over 30 days gone. The notification's link names the household (`?group=`), so it
opens that household's repeating entries whichever one was selected. A member sets the lead in the
household's settings
(`libs/ui/recurring/bill-reminder.tsx`, `apps/spa/src/state/bill-reminder.ts`): any role may change
their own, online only, and the last answer stays readable offline. The admin panel's Repeating
entries page counts members per lead and lists up to `ADMIN_BILL_REMINDER_MEMBER_LIMIT` (50) of
them, newest change first; a member with the reminders off has no row and is neither counted nor
listed. The data export has a `bill_reminders` section with the member's lead and e-mail flag per
household, and leaves the sent keys out. The daily budget messages (`budgets.daily-messages`,
`libs/server/jobs/budget-messages.ts`) run at `20 * * * *`: a member with a row in
`budget_message_settings` gets one `budget.daily` inbox notification and web push a day, in the
first run once the household's local hour reaches the row's `hour` (0 to 23). A member of any role
turns it on, and picks the hour, in the household's settings (`household.setBudgetMessage`, default
8:00); off deletes the row. The admin panel's Repeating entries page counts the members with it on
and lists up to `ADMIN_BUDGET_MESSAGE_MEMBER_LIMIT` (50) of them, newest change first. The text says
what is left to spend this month, or how far over the budget the household is (`budgetLeft` in
`libs/domain/budgets/+lib.ts`). Its link names the household (`?group=`), so it opens that
household's budgets. When the month has no limit or envelope, a budget is left out of the
total, or the figure is too large to be exact, the member gets nothing that day and no key is
written, so a budget set later the same day still sends. A household whose plan does not include
budgets is skipped the same way without writing a key, so it starts again on the day they pay
(gifted plans and billing-off servers are unaffected). A unique key on member, household and local
date (`budget_messages_sent`) makes a rerun send nothing twice, and the nightly cleanup removes keys
over 30 days old. The worker builds the budget reader (`apps/worker/budget-reader.ts`) and, for households whose plan includes budgets, reads the
month once per member each hour until the message is sent; without a reader the job logs `budget
messages: off` and does nothing. A household whose budgets cannot be read is logged by id and
skipped for that run.

### Bill reminders by e-mail

A member can also turn on e-mail for a household's reminders (`household.setBillReminder` with
`email: true`; a save that leaves `email` out keeps it), with the "E-mail me too" switch under the
reminder choice in the group's settings; the admin repeating entries page shows it as an "Also by
e-mail" badge. The reminder's key then gets an `id`, and the same transaction queues
`recurring.bill-reminder-mail` (`libs/server/jobs/bill-reminder-mail.ts`) for it, so a rerun queues
nothing twice. That job reads the rule, the household, the setting and the account again by the
key's `id`, and sends nothing when the rule or the membership is gone, e-mail was turned off since,
the account is deleted or blocked, or mail is off. Without a proven address or `SUBSCRIBERS_SECRET`
it logs a warning and sends nothing; a failed send throws, so the job is retried. The mail is
written in the reader's language and names the days left on the household's date when the job runs;
a bill past its date is not mailed. Its link to the repeating entries names the household
(`?group=`), as the notification's does.

The mail carries a signed unsubscribe link, in its body and, for an `https` app address, as
`List-Unsubscribe` with one-click POST. Its token carries only the user id, under a purpose of its
own (`bill-reminder.unsubscribe`), so a weekly digest or newsletter token does not pass for it.
`GET /api/bill-reminders/unsubscribe` redirects to the app's page `/reminders/unsubscribe`; `POST`
turns e-mail off in every household of the person and keeps each lead, so the inbox and push
reminders go on. It needs no session, answers `no-store`, shares the per-IP token budget with the
newsletter and the digest, refuses a token over 256 characters before any crypto work, and answers
503 without `SUBSCRIBERS_SECRET`.

## Failures

A failed attempt is retried after 1 s, 2 s, 4 s and so on, up to 15 minutes. After 20 attempts,
about two and a half hours, the worker gives up: the row is closed and keeps the error's class,
never its message (`JOB_RETRY` in `libs/server/jobs/job-failures.ts`). The worker logs every failed
attempt and the last one as `abandoned`, each with the row's `jobId`, `kind` and `requestId`. A run
whose worker died is taken again after its lease of 60 seconds.

A long newsletter send is split so it never outlives that lease. Each run of
`subscribers.send-issue` mails for up to 40 seconds. At the deadline it queues the next run
immediately if it recorded any new deliveries or permanent refusals. Otherwise the worker backs
off. Later runs skip both delivered and permanently refused addresses for this issue and try new
recipients before temporary refusals. After a full pass the worker retries any unresolved failures.
Each run reports deliveries, permanent refusals and failures separately.

The nightly cleanup removes finished rows after 7 days.

## In the admin

The Jobs module (`/jobs` on the admin host) lists every run with its state: Scheduled, Due now,
Running, Waiting to retry, Failed, Done or Cancelled. An operator can:

- **Run again** a failed run: its attempts start over. Refused when a newer run of the same job
  waits.
- **Run now** a run that waits: its time becomes now. On the Repeating tab, Run now on a repeating
  job moves its waiting run, or starts it again if it was cancelled; it never writes a second
  waiting run.
- **Cancel** a run that waits and is not running. A cancelled repeating job starts again the next
  time the worker starts. A kind with `cannotCancel` in the registry has no Cancel, and the API
  refuses it with that text: `blog.publish` is stopped by unscheduling the post on the Blog page.
  Run now on a `blog.publish` run before the post's time publishes nothing and queues the run
  for that time again ([blog.md](blog.md)).

Each action is guarded in SQL against a worker that takes the run at the same moment, and is
written to the audit log. Group changes (`note.created` and the like) are not jobs and are not
listed: replaying them out of order is unsafe.
