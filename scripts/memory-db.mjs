import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

// Only used in tests and local previews. The deployed Worker uses the Sites database.
export function database(t) {
  const s = new DatabaseSync(':memory:');
  s.exec(readFileSync('drizzle/0000_raid.sql', 'utf8'));
  t?.after(() => s.close());
  // Use the actual production migration and queries with an in-memory D1 adapter.
  function prepare(sql, values = []) {
    const stmt = s.prepare(sql);
    return {
      bind(...v) {
        return prepare(sql, v);
      },
      first() {
        return stmt.get(...values) ?? null;
      },
      all() {
        return {
          results: stmt.all(...values),
          meta: { changes: s.prepare('select changes() as n').get().n },
        };
      },
      run() {
        return stmt.run(...values);
      },
    };
  }
  const batch = (steps) => {
    s.exec('BEGIN');
    try {
      const results = steps.map((q) => q.all());
      s.exec('COMMIT');
      return results;
    } catch (e) {
      s.exec('ROLLBACK');
      throw e;
    }
  };
  return { prepare, batch };
}
