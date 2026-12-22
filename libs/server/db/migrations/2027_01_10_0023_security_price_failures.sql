-- spy4x/pursekin#741: when a security price call last failed, so the admin's Exchange rates page
-- can list the holdings whose last call failed.
--
-- `failed_at` is the last failed attempt of the holding, null for never; it never moves back. A
-- holding's last call failed while `failed_at` is not before `attempted_at`: a later answer moves
-- `attempted_at` past it. Rows from before this column read as never failed.

ALTER TABLE security_prices ADD COLUMN failed_at TIMESTAMPTZ(3);
