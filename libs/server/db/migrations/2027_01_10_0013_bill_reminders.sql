-- spy4x/pursekin#48: reminders before a repeating expense falls due.
--
-- A member's choice in a household: how many days before a bill the reminder comes, on the day
-- itself being 0. No row is off. The row goes with the membership, so a member who leaves, or
-- is removed, gets no reminder.
CREATE TABLE bill_reminder_settings (
    group_id UUID NOT NULL,
    user_id INT4 NOT NULL,
    days_before INT2 NOT NULL,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (group_id, user_id),
    FOREIGN KEY (group_id, user_id) REFERENCES group_members (group_id, user_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT bill_reminder_settings_days_before_check CHECK (days_before IN (0, 1, 3, 7))
);

-- The reminders already sent: the key that makes the hourly job idempotent. One row per member,
-- rule and occurrence date; the nightly cleanup removes rows whose date is a month past.
CREATE TABLE bill_reminders_sent (
    user_id INT4 NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rule_id UUID NOT NULL REFERENCES recurring_rules(id) ON DELETE CASCADE,
    occurrence_date DATE NOT NULL,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (user_id, rule_id, occurrence_date)
);

-- The nightly cleanup's range delete, and the rule's cascade.
CREATE INDEX idx_bill_reminders_sent_occurrence_date ON bill_reminders_sent (occurrence_date);
CREATE INDEX idx_bill_reminders_sent_rule_id ON bill_reminders_sent (rule_id);
