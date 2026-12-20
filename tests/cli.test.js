'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { index, report } = require('../src/ledger.js');
const sample = require('../examples/campus.json');
const run = (...args) => spawnSync(process.execPath, ['cli.js', 'examples/campus.json', ...args],
  { cwd: path.join(__dirname, '..'), encoding: 'utf8' });

test('CLI output agrees with the browser engine', () => {
  const child = run('--days', '30', '--minutes', '55');
  assert.equal(child.status, 0);
  assert.deepEqual(JSON.parse(child.stdout), report(index(sample), 30, 55));
});

test('release gate signals unresolved findings while emitting a report', () => {
  const child = run('--summary', '--gate', '--minutes', '0');
  assert.equal(child.status, 2);
  assert.equal(JSON.parse(child.stdout).plan.score, 0);
});

test('invalid or duplicate flags are distinct from an unresolved assessment', () => {
  for (const args of [['--days', '0'], ['--minutes', '1.2'], ['--unknown'], ['--gate', '--gate']]) {
    const child = run(...args);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
  }
});
