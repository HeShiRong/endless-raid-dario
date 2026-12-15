CREATE TABLE fighters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, skillName TEXT NOT NULL DEFAULT '',
  sprite INTEGER NOT NULL, palette INTEGER NOT NULL,
  hp INTEGER NOT NULL DEFAULT 100, reviveAt INTEGER NOT NULL DEFAULT 0,
  protectedUntil INTEGER NOT NULL,
  playing INTEGER NOT NULL DEFAULT 1,
  edited INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE links (
  player INTEGER NOT NULL REFERENCES fighters(id) ON DELETE CASCADE,
  tab TEXT NOT NULL, expires INTEGER NOT NULL,
  PRIMARY KEY (player, tab)
);
--> statement-breakpoint
CREATE INDEX by_expiry ON links(expires, player);
--> statement-breakpoint
CREATE TABLE arena (
  id INTEGER PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 0,
  due INTEGER NOT NULL DEFAULT 0,
  lease INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT '{}'
);
