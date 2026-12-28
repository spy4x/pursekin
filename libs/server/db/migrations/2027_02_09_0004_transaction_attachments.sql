-- Receipts stay with an entry in the trash. Only a permanent delete cascades to them.
CREATE TABLE transaction_attachments (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    object_key VARCHAR(200) NOT NULL,
    name VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    size_bytes INT4 NOT NULL,
    created_by_user_id INT4 REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT transaction_attachments_object_key_unique UNIQUE (object_key),
    CONSTRAINT transaction_attachments_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 255),
    CONSTRAINT transaction_attachments_size_check CHECK (size_bytes >= 1)
);

CREATE INDEX idx_transaction_attachments_transaction ON transaction_attachments (transaction_id, created_at, id);
CREATE INDEX idx_transaction_attachments_created_by ON transaction_attachments (created_by_user_id);

CREATE TRIGGER transaction_attachments_queue_deletion
    AFTER DELETE ON transaction_attachments
    FOR EACH ROW EXECUTE FUNCTION queue_attachment_deletion();
