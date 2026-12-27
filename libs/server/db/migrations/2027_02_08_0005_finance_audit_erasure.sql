-- Pursekin's own events, which 2027_02_08_0002_group_audit_erasure does not know, name accounts and
-- categories and hold balances. Only a household's log writes these kinds, so a row without its
-- group belongs to a household deleted before the trigger existed.
UPDATE audit_events
SET details = erased_group_details(event_kind, details)
WHERE group_id IS NULL AND details <> '{}' AND (
    event_kind LIKE 'account.%' OR event_kind LIKE 'category.%' OR event_kind LIKE 'household.%'
);
