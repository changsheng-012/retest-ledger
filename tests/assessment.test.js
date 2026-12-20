'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { index, assess, report } = require('../src/ledger.js');
const campus = require('../examples/campus.json');

const finding = { id: 'R-1', service: 'Kiosk', control: 'Data retention',
  scope: 'rev.1', opened: '2024-02-01', weight: 5 };
const receipt = { id: 'R-1', scope: 'rev.1', date: '2024-02-29', outcome: 'pass', coverage: 'full' };
const base = { version: 1, name: 'Test case', asOf: '2024-03-14', findings: [finding], records: [receipt], reviews: [] };
const row = (events, days = 14) => assess(index({
  ...base, records: events.map(data => ({ ...receipt, ...data }))
}), days).rows[0];

test('the campus comparison separates repeat failures from unsupported closure', () => {
  const result = report(index(campus));
  assert.deepEqual(result.counts, { verified: 10, gap: 8, open: 6, naiveClosures: 18, unsupported: 8 });
  assert.equal(result.plan.score, 24);
  assert.equal(result.plan.covered.length, 6);
  assert.equal(report(index(campus), 14, 55).plan.covered.length, 8);
  assert.equal(assess(index(campus), 30).counts.verified, 12);
});

for (const [description, events, reason] of [
  ['absence cannot close a finding', [], 'absent'],
  ['a skipped check supersedes an older pass', [{}, { outcome: 'skip', date: '2024-03-04' }], 'skipped'],
  ['scope must match exactly', [{ scope: 'REV.1' }], 'scope'],
  ['wrong-scope failure stays unverified', [{ outcome: 'fail', scope: 'old' }], 'scope'],
  ['partial pass leaves a gap', [{ coverage: 'partial' }], 'partial'],
  ['partial failure stays open', [{ outcome: 'fail', coverage: 'partial' }], 'failed'],
  ['old failure stays open', [{ outcome: 'fail', date: '2024-02-02' }], 'failed'],
  ['a repeated identical receipt is harmless', [{}, {}], 'passed'],
  ['a same-day disagreement prevents closure', [{}, { outcome: 'fail' }], 'conflict'],
  ['different same-day coverage prevents closure', [{}, { coverage: 'partial' }], 'conflict'],
  ['a later full pass supersedes a failure', [{ outcome: 'fail' }, { date: '2024-03-01' }], 'passed'],
  ['a later failure supersedes a full pass', [{ outcome: 'fail', date: '2024-03-01' }, {}], 'failed']
]) {
  test(description, () => {
    assert.equal(row(events).reason, reason);
    assert.deepEqual(row(events), row([...events].reverse()));
  });
}

test('age is inclusive and measured in UTC across leap day', () => {
  assert.equal(row([{}]).age, 14);
  assert.equal(row([{}], 14).reason, 'passed');
  assert.equal(row([{}], 13).reason, 'stale');
  assert.equal(row([{ date: base.asOf }]).age, 0);
});

test('a conflict containing a failure never inflates the absence comparison', () => {
  const snapshot = { ...base, records: [receipt, { ...receipt, outcome: 'fail' }] };
  const { counts } = assess(index(snapshot));
  assert.equal(counts.gap, 1);
  assert.equal(counts.naiveClosures, 0);
  assert.equal(counts.unsupported, 0);
});

test('reject impossible, pre-baseline, same-baseline and future records', () => {
  for (const date of ['2024-02-30', '2024-01-31', finding.opened, '2024-03-15', '2024-3-1', null]) {
    assert.throws(() => row([{ date }]), /date|after/);
  }
});

test('reject ambiguous identity, unknown fields, invalid weights and bad review links', () => {
  const review = { id: 'task', title: 'Review', covers: ['R-1'], minutes: 20 };
  for (const patch of [
    { version: 2 }, { findings: [] }, { findings: [finding, finding] },
    { findings: [{ ...finding, weight: 2.5 }] }, { findings: [{ ...finding, id: '   ' }] },
    { findings: [{ ...finding, scope: 'x"onclick=' }] }, { name: ' ' }, { notes: 'extra' },
    { records: [{ ...receipt, id: 'unlinked' }] }, { records: [{ ...receipt, coverage: 'unknown' }] },
    { records: [{ ...receipt, outcome: 'OK' }] }, { reviews: [{ ...review, minutes: 0 }] },
    { reviews: [review, review] }, { reviews: [{ ...review, covers: ['R-1', 'R-1'] }] },
    { reviews: [{ ...review, covers: ['other'] }] }, { reviews: [{ ...review, covers: [] }] }
  ]) assert.throws(() => index({ ...base, ...patch }));
});

test('policy and budget require bounded integers', () => {
  for (const days of [0, -1, 366, 2.5, '7', NaN]) assert.throws(() => report(index(base), days), /days/);
  for (const m of [-1, 481, 1.5, '2', NaN]) assert.throws(() => report(index(base), 1, m), /minutes/);
});

test('a plan and alternative policy never mutate the original records', () => {
  const before = structuredClone(campus);
  const dataset = index(campus);
  report(dataset, 30, 55);
  report(dataset, 1, 0);
  assert.deepEqual(campus, before);
});
