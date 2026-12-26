import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeEnvironments } from '../static/environments.js';

const sources = {
  host: { status: 'ok', days: { '2025-12-31': [7, 3, 2, 1], '2026-01-02': [20, 15, 10, 5] } },
  dev: { status: 'stopped', days: { '2026-01-01': [40, 4, 30, 2], '2026-02-01': [2, 8, 1, 3] } },
  new: { status: 'ok', days: {} },
  failed: { status: 'error', days: {} },
};

test('period totals count cache reads once and preserve idle and stopped environments', () => {
  const result = summarizeEnvironments(sources, { agent: 'all', date: '2026-01' });
  assert.deepEqual(result.sum, { codex: 60, agy: 19, cache: 47, total: 79 });
  assert.deepEqual(result.rows.map(row => row.name), ['dev', 'host', 'failed']);
  assert.equal(result.rows[0].status, 'stopped');
  assert.deepEqual(result.idle, ['new']);
});

test('inclusive UTC ranges select only the requested tool and its cache', () => {
  const range = { start: '2025-12-31', end: '2026-01-01' };
  assert.deepEqual(summarizeEnvironments(sources, { ...range, agent: 'codex' }).sum,
    { codex: 47, agy: 0, cache: 32, total: 47 });
  assert.deepEqual(summarizeEnvironments(sources, { ...range, agent: 'antigravity' }).sum,
    { codex: 0, agy: 7, cache: 3, total: 7 });
});

test('container and history switches are independent of the active period', () => {
  const options = { agent: 'all', date: '2026-01-02', containers: true };
  assert.equal(summarizeEnvironments(sources, options).sum.total, 0);
  assert.equal(summarizeEnvironments(sources, { ...options, history: true }).sum.total, 54);
  assert.equal(summarizeEnvironments(sources, { agent: 'all', date: '2026' }).sum.total, 89);
});
