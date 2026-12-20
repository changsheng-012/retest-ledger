'use strict';

const fs = require('node:fs');
const { index, report, MAX_BYTES } = require('./src/ledger.js');

const usage = 'node cli.js <dataset.json> [--days 14] [--minutes 45] [--summary] [--gate]';

function run(args) {
  if (args.length === 1 && args[0] === '--help') return console.log(usage);
  const filename = args.shift();
  if (!filename || filename.startsWith('--')) throw new Error(usage);
  const flags = new Map();
  while (args.length) {
    const key = args.shift();
    if (flags.has(key)) throw new Error('Duplicate flag. ' + usage);
    if (['--gate', '--summary'].includes(key)) flags.set(key, true);
    else if (['--days', '--minutes'].includes(key) && /^\d+$/.test(args[0])) {
      flags.set(key, Number(args.shift()));
    } else throw new Error(usage);
  }
  const stat = fs.statSync(filename);
  if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Choose a JSON file up to 64 MiB.');
  let input;
  try {
    input = JSON.parse(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Unable to read valid UTF-8 JSON.');
  }
  const result = report(index(input), flags.get('--days'), flags.get('--minutes'));
  if (flags.has('--summary')) {
    const { name, asOf, days, counts, plan } = result;
    console.log(JSON.stringify({ name, asOf, days, counts, plan: {
      method: plan.method, minutes: plan.minutes, used: plan.used,
      gapsCovered: plan.covered.length, score: plan.score, totalWeight: plan.totalWeight,
      reviews: plan.picks.map(p => p.title)
    } }, null, 2));
  } else console.log(JSON.stringify(result, null, 2));
  if (flags.has('--gate') && (result.counts.gap || result.counts.open)) process.exitCode = 2;
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error('Retest Ledger — ' + error.message);
  process.exitCode = 1;
}
