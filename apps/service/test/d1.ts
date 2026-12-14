// D1 stand-in for tests: the real migrations on Node's built-in SQLite.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function memoryD1(): D1Database {
  const db = new DatabaseSync(":memory:");
  const dir = join(__dirname, "../migrations");
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(join(dir, f), "utf8"));
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => (db.prepare(sql).get(...(args as never[])) as unknown) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as never[])) as unknown[] }),
    run: async () => {
      if (/returning/i.test(sql)) db.prepare(sql).get(...(args as never[]));
      else db.prepare(sql).run(...(args as never[]));
      return { success: true };
    },
  });
  return { prepare: (sql: string) => stmt(sql) } as unknown as D1Database;
}
