-- @spy4x/billing 1.151.0 added BillingEventType.PurchaseCompleted (6), so billing_events must
-- accept it so applyEvent records and ignores a purchase webhook instead of failing the insert.
ALTER TABLE billing_events
    DROP CONSTRAINT billing_events_event_type_check,
    ADD CONSTRAINT billing_events_event_type_check CHECK (event_type BETWEEN 1 AND 6) NOT VALID;
ALTER TABLE billing_events VALIDATE CONSTRAINT billing_events_event_type_check;
