'use strict';

const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { index, report } = require('../src/ledger.js');
const n = Number(process.argv[2] || 100000);
if (!Number.isInteger(n) || n < 100 || n > 100000) throw new Error('Choose 100–100000 findings.');

const data = { version: 1, name: 'Synthetic scale run', asOf: '2026-12-20', findings: [], records: [],
  reviews: Array.from({ length: 16 }, (_, i) =>
    ({ id: 'B' + i, title: 'Review ' + i, minutes: 5 + i, covers: [] })) };

for (let i = 0; i < n; i++) {
  const id = 'R' + i;
  data.findings.push({ id, service: 'Team ' + i % 50, control: 'Review ' + i % 60,
    scope: 'v2', opened: '2026-10-19', weight: 1 + i % 5 });
  data.records.push({ id, date: '2026-11-15', scope: 'v2', outcome: 'fail', coverage: 'full' });
  data.records.push({ id, date: '2026-12-19', scope: 'v2', outcome: ['skip', 'pass', 'fail', 'pass'][i % 4], coverage: 'full' });
  const a = Math.floor(i / 4) % 16;
  data.reviews[a].covers.push(id);
  data.reviews[(a + 5) % 16].covers.push(id);
}
const bytes = Buffer.byteLength(JSON.stringify(data));
const samples = [];
for (let j = 0; j < 5; j++) {
  const start = performance.now();
  const result = report(index(data), 14, 45);
  samples.push(Math.round(performance.now() - start));
  assert.equal(result.rows.length, n);
  assert.equal(result.counts.gap, Math.ceil(n / 4));
  assert.equal(result.counts.verified, Math.floor(n / 2));
  assert.equal(result.plan.method, 'exact');
  assert.ok(result.plan.used <= 45);
}
console.log(JSON.stringify({ node: process.version, os: process.platform, arch: process.arch,
  findings: n, records: data.records.length, bundles: data.reviews.length, links: 2 * n, bytes,
  runMilliseconds: samples, medianMilliseconds: [...samples].sort((a, b) => a - b)[2],
  maxRssMiB: Math.round(process.resourceUsage().maxRSS / 1024) }, null, 2));
