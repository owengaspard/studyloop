import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
const nano = (usd) => Math.ceil(usd * 1e9);
export function createBudget({ filename = ':memory:', limitUsd = 0.5 } = {}) {
  if (!Number.isFinite(limitUsd) || limitUsd < 0)
    throw new Error('API budget must be a finite nonnegative number.');
  const db = new DatabaseSync(filename);
  db.exec(
    'PRAGMA busy_timeout = 3000; CREATE TABLE IF NOT EXISTS api_usage (id TEXT PRIMARY KEY, model TEXT NOT NULL, charged INTEGER NOT NULL, reported INTEGER, created_at TEXT NOT NULL)',
  );
  const total = () =>
    Number(
      db
        .prepare('SELECT COALESCE(SUM(charged),0) AS total FROM api_usage')
        .get().total,
    );
  return {
    reserve(usd, model) {
      if (!Number.isFinite(usd) || usd < 0)
        throw new Error('Invalid API cost estimate.');
      const amount = nano(usd);
      db.exec('BEGIN IMMEDIATE');
      try {
        if (total() + amount > nano(limitUsd))
          throw new Error(
            `Studyloop API budget reached ($${limitUsd.toFixed(2)}). Increase API_BUDGET_USD in .env only when you want to allow more spending.`,
          );
        const id = randomUUID();
        db.prepare(
          'INSERT INTO api_usage (id,model,charged,created_at) VALUES (?,?,?,?)',
        ).run(id, model, amount, new Date().toISOString());
        db.exec('COMMIT');
        return id;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    settle(id, actualUsd) {
      if (
        typeof actualUsd === 'number' &&
        Number.isFinite(actualUsd) &&
        actualUsd >= 0
      ) {
        const value = nano(actualUsd);
        db.prepare('UPDATE api_usage SET charged=?, reported=? WHERE id=?').run(
          value,
          value,
          id,
        );
      }
    },
    status() {
      const row = db
        .prepare(
          'SELECT COALESCE(SUM(reported),0) AS reported, COUNT(*) AS requests FROM api_usage',
        )
        .get();
      return {
        limitUsd,
        accountedUsd: total() / 1e9,
        reportedUsd: Number(row.reported) / 1e9,
        requests: Number(row.requests),
      };
    },
    close: () => db.close(),
  };
}
