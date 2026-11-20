import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
export function createDb(filename) {
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(
    'CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, name TEXT NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)',
  );
  db.exec(
    'CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY,value TEXT NOT NULL)',
  );
  const parse = (row) =>
    row ? { ...JSON.parse(row.state), revision: row.revision } : null;
  return {
    initialized: () =>
      Boolean(
        db.prepare("SELECT value FROM app_meta WHERE key='initialized'").get(),
      ),
    markInitialized: () =>
      db
        .prepare(
          "INSERT OR REPLACE INTO app_meta (key,value) VALUES ('initialized','1')",
        )
        .run(),
    remove(id, revision) {
      const result = db
        .prepare('DELETE FROM courses WHERE id=? AND revision=?')
        .run(id, revision);
      if (!result.changes)
        throw Object.assign(new Error('Course changed. Refresh and retry.'), {
          status: 409,
        });
    },
    list: () =>
      db.prepare('SELECT * FROM courses ORDER BY rowid').all().map(parse),
    get: (id) =>
      parse(db.prepare('SELECT * FROM courses WHERE id = ?').get(id)),
    create(name) {
      const state = {
        id: randomUUID(),
        name,
        materials: [],
        concepts: [],
        questions: [],
        attempts: [],
        logs: [],
        createdAt: new Date().toISOString(),
      };
      db.prepare('INSERT INTO courses (id,name,state) VALUES (?,?,?)').run(
        state.id,
        name,
        JSON.stringify(state),
      );
      return { ...state, revision: 0 };
    },
    save(state) {
      const result = db
        .prepare(
          'UPDATE courses SET state = ?, name = ?, revision = revision+1 WHERE id = ? AND revision = ?',
        )
        .run(JSON.stringify(state), state.name, state.id, state.revision);
      if (!result.changes)
        throw Object.assign(
          new Error('Course changed. Refresh and try again.'),
          { status: 409 },
        );
      state.revision++;
      return state;
    },
    close: () => db.close(),
  };
}
