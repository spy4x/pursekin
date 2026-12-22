-- spy4x/pursekin#422: a daily message with what is left to spend this month by the budgets.
--
-- A member's choice in a household: from which hour of the household's own day the message comes.
-- No row is off. The row goes with the membership, so a member who leaves, or is removed, gets no
-- message.
CREATE TABLE budget_message_settings (
    group_id UUID NOT NULL,
    user_id INT4 NOT NULL,
    hour INT2 NOT NULL DEFAULT 8,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (group_id, user_id),
    FOREIGN KEY (group_id, user_id) REFERENCES group_members (group_id, user_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT budget_message_settings_hour_check CHECK (hour BETWEEN 0 AND 23)
);

-- The messages already sent: the key that makes the hourly job idempotent. One row per member,
-- household and local date; the nightly cleanup removes rows a month old.
CREATE TABLE budget_messages_sent (
    user_id INT4 NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    local_date DATE NOT NULL,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (user_id, group_id, local_date)
);

-- The nightly cleanup's range delete.
CREATE INDEX idx_budget_messages_sent_local_date ON budget_messages_sent (local_date);
