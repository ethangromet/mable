CREATE TABLE members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK(role IN ('viewer','contributor'))
);
--> statement-breakpoint
CREATE TABLE documents (
  version INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL UNIQUE,
  body TEXT
);
--> statement-breakpoint
CREATE TABLE configuration (key TEXT PRIMARY KEY, value TEXT NOT NULL);
