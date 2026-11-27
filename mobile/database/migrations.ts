export const coachSchema = `
CREATE TABLE IF NOT EXISTS coach_records (
 id TEXT PRIMARY KEY NOT NULL,
 kind TEXT NOT NULL,
 payload TEXT NOT NULL,
 createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS coach_records_kind ON coach_records(kind);
`;
