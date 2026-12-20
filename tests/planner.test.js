'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { plan } = require('../src/ledger.js');

const gaps = weights => ({ rows: weights.map((weight, i) => ({ id: 'r' + i, status: 'gap', weight })) });
const bundle = (id, minutes, ids) => ({ id, minutes, title: 'Review ' + id, covers: ids.map(n => 'r' + n) });

// Independent tiny-instance oracle. Enumerate by recursion and count the
// union of IDs directly, without using masks or the implementation's scores.
function brute(rows, reviews, budget) {
  let score = 0, used = 0;
  function visit(i, time, covered) {
    if (time > budget) return;
    if (i === reviews.length) {
      const value = rows.reduce((n, r) => n + (covered.has(r.id) ? r.weight : 0), 0);
      if (value > score || (value === score && time < used)) {
        score = value;
        used = time;
      }
      return;
    }
    visit(i + 1, time, covered);
    const option = reviews[i];
    visit(i + 1, time + option.minutes, new Set([...covered, ...option.covers]));
  }
  visit(0, 0, new Set());
  return { score, used };
}

test('exact solver matches an independent exhaustive search on 250 seeded instances', () => {
  let seed = 12026;
  function random(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * n);
  }
  for (let trial = 0; trial < 250; trial++) {
    const data = gaps(Array.from({ length: 1 + random(12) }, () => 1 + random(5)));
    const reviews = Array.from({ length: 1 + random(9) }, (_, i) =>
      bundle('B' + i, 1 + random(20), data.rows.map((_, n) => n).filter(() => random(3) === 0)))
      .filter(b => b.covers.length);
    const budget = random(60);
    const outcome = plan(data, reviews, budget);
    const expected = brute(data.rows, reviews, budget);
    assert.equal(outcome.method, 'exact');
    assert.deepEqual({ score: outcome.score, used: outcome.used }, expected, 'Trial ' + trial);
    assert.deepEqual(outcome, plan(data, [...reviews].reverse(), budget));
    assert.deepEqual(outcome.picks.flatMap(p => p.added).sort(), outcome.covered);
  }
});

test('overlap, verified and open rows give no extra points', () => {
  const data = gaps([5, 2, 1, 5, 5]);
  data.rows[3].status = 'open';
  data.rows[4].status = 'verified';
  const p = plan(data, [bundle('A', 3, [0, 1, 3]), bundle('B', 5, [1, 2, 4])], 8);
  assert.equal(p.score, 8);
  assert.equal(p.totalWeight, 8);
  assert.deepEqual(p.picks[1].added, ['r2']);
  assert.deepEqual(p.remaining, []);
});

test('a locally attractive first pick can lose to two complementary reviews', () => {
  const p = plan(gaps([4, 4, 3, 3]), [
    bundle('A', 6, [0, 1]), bundle('B', 5, [0, 2]), bundle('C', 5, [1, 3])
  ], 10);
  assert.deepEqual(p.picks.map(b => b.id), ['B', 'C']);
  assert.equal(p.score, 14);
});

test('equal scores prefer less time, then a stable ID order', () => {
  const p = plan(gaps([1]), [bundle('Z', 2, [0]), bundle('A', 3, [0]), bundle('B', 2, [0])], 10);
  assert.deepEqual(p.picks.map(b => b.id), ['B']);
});

test('no proposals, no gaps and zero minutes work without special input', () => {
  const reviews = [bundle('A', 1, [0])];
  assert.equal(plan(gaps([1]), reviews, 0).used, 0);
  assert.deepEqual(plan(gaps([]), reviews, 10).picks, []);
  assert.deepEqual(plan(gaps([3]), [], 30).remaining, ['r0']);
});

test('the 17th eligible review switches to a bounded, labelled estimate', () => {
  const data = gaps(Array(17).fill(1));
  const options = data.rows.map((_, i) => bundle('B' + i, 1, [i]));
  assert.equal(plan(data, options.slice(0, 16), 6).method, 'exact');
  const p = plan(data, options, 6);
  assert.equal(p.method, 'estimated');
  assert.equal(p.used, 6);
  assert.equal(p.score, 6);
  assert.equal(new Set(p.covered).size, 6);
  assert.deepEqual(p, plan(data, options.reverse(), 6));
});

test('estimated plan also checks the best individual review', () => {
  const data = gaps([1, 5]);
  const options = Array.from({ length: 16 }, (_, i) => bundle('small' + i, 1, [0]));
  const p = plan(data, options.concat(bundle('large', 10, [1])), 10);
  assert.equal(p.method, 'estimated');
  assert.equal(p.score, 5);
});
