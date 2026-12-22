-- spy4x/pursekin#421: bill reminders by e-mail, a third channel next to the inbox and the push.
--
-- A member's choice to get each reminder by e-mail too; off by default. The unsubscribe link in
-- the mail turns this off and leaves `days_before`, the inbox and the push, as they are.
ALTER TABLE bill_reminder_settings ADD COLUMN email BOOLEAN NOT NULL DEFAULT false;

-- The mail job's id for a reminder sent by e-mail too, `NULL` when no mail was queued. The job
-- names this row, as a job names a UUID, and the operator's job list finds its person here.
ALTER TABLE bill_reminders_sent ADD COLUMN id UUID UNIQUE;
