import test from 'node:test';
import assert from 'node:assert/strict';
import { createBudget } from '../server/budget.js';
test('reserves before requests and stops when the app budget is exhausted', () => {
  const b = createBudget({ limitUsd: 0.01 });
  try {
    b.reserve(0.006, 'model');
    assert.throws(() => b.reserve(0.005, 'model'), /budget/i);
    assert.equal(b.status().accountedUsd, 0.006);
  } finally {
    b.close();
  }
});
test('settles actual usage and keeps uncertain requests conservatively charged', () => {
  const b = createBudget({ limitUsd: 0.5 });
  try {
    const id = b.reserve(0.005, 'model');
    b.settle(id, 0.001);
    b.reserve(0.003, 'model');
    assert.equal(b.status().accountedUsd, 0.004);
    assert.equal(b.status().reportedUsd, 0.001);
  } finally {
    b.close();
  }
});
test('usage persists across reopening and invalid configuration fails closed', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'studyloop-budget-'));
  try {
    let b = createBudget({
      filename: join(dir, 'usage.sqlite'),
      limitUsd: 0.01,
    });
    b.reserve(0.007, 'model');
    b.close();
    b = createBudget({ filename: join(dir, 'usage.sqlite'), limitUsd: 0.01 });
    try {
      assert.throws(() => b.reserve(0.004, 'model'), /budget/i);
    } finally {
      b.close();
    }
    assert.throws(() => createBudget({ limitUsd: NaN }), /budget/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
