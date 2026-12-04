import 'dotenv/config';
import express from 'express';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDb } from './db.js';
import { createAgent } from './agent.js';
import { createBudget } from './budget.js';
import { createApp } from './app.js';
const root = fileURLToPath(new URL('../', import.meta.url));
if (
  process.env.NODE_ENV === 'production' &&
  !existsSync(`${root}dist/index.html`)
) {
  console.error('Build the app first with npm run build, then run npm start.');
  process.exit(1);
}
mkdirSync(`${root}data`, { recursive: true });
const db = createDb(`${root}data/studyloop.sqlite`);
const budget = createBudget({
  filename: `${root}data/usage.sqlite`,
  limitUsd: Number(process.env.API_BUDGET_USD ?? 0.5),
});
const agent = createAgent({ budget });
const app = createApp({ db, agent });
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(`${root}dist`));
  app.get('/{*path}', (_req, res) => res.sendFile(`${root}dist/index.html`));
}
const port = Number(process.env.PORT) || 3001;
const server = app.listen(port, '127.0.0.1', (error) => {
  if (error) {
    console.error(
      `Cannot start Studyloop API on port ${port}: ${error.code || error.message}`,
    );
    db.close();
    budget.close();
    process.exit(1);
  }
  console.log(`Studyloop API: http://127.0.0.1:${port} (${agent.mode} mode)`);
});
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(() => {
      db.close();
      budget.close();
      process.exit(0);
    }),
  );
