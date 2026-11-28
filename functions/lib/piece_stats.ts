// Per-piece counters: views, Buy clicks and "Ask about this piece" clicks.
// Only daily totals are stored. No cookies, IP addresses or visitor ids.
export const TABLE_SQL = `CREATE TABLE IF NOT EXISTS piece_stats (
  day TEXT NOT NULL,
  piece_id TEXT NOT NULL,
  event TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, piece_id, event, source)
)`;

// Days are counted in Pacific time, matching when Robby posts.
export function pacificDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(date);
}
