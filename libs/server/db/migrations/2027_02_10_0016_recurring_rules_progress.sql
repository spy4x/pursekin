-- What a repeating rule's earlier schedules used of its count (spy4x/pursekin#1257):
-- {"through": "YYYY-MM-DD", "used": n}, saved when the schedule changes; NULL until then.
ALTER TABLE recurring_rules ADD COLUMN IF NOT EXISTS progress JSONB;
