/* Shared by the browser and the CLI. This module has no network or file access. */
(function (root) {
  'use strict';

  const DAY = 86_400_000;
  const MAX_BYTES = 64 * 1024 * 1024;
  const reasons = {
    absent:   ['Missing retest', 'No result was recorded after the original finding.', 'Ask the owner for the missing retest record.'],
    conflict: ['Conflicting records', 'The latest day has inconsistent results, scope or coverage.', 'Reconcile the records with their owners and document the authoritative result.'],
    skipped:  ['Check skipped', 'The latest record says the check was skipped.', 'Request a completion record for the original scope.'],
    scope:    ['Scope changed', 'The latest result refers to a different scope.', 'Confirm whether the original service and control were included.'],
    partial:  ['Partial coverage', 'The latest pass covers only part of the original check.', 'Ask for the coverage record for the complete check.'],
    stale:    ['Expired evidence', 'The latest pass is older than the selected time limit.', 'Request a more recent assessment record.'],
    failed:   ['Repeat failure', 'The latest comparable check still records a failure.', 'Keep the finding open and inform the remediation owner.'],
    passed:   ['Full pass', 'The latest pass is recent, complete and in the original scope.', 'Review the supporting record before approving closure.']
  };

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  function integer(value, low, high, field) {
    check(Number.isSafeInteger(value) && low <= value && value <= high,
      `${field} must be an integer between ${low} and ${high}.`);
    return value;
  }
  function shape(obj, fields, label) {
    const keys = fields.split(' ');
    check(obj && typeof obj === 'object' && !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k)),
      `${label} must contain exactly these fields — ${keys.join(', ')}.`);
  }
  function string(value, label, id = false) {
    check(typeof value === 'string' && value === value.trim() && value.length > 0 &&
      value.length <= 96 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value) &&
      (!id || /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/.test(value)),
      `Invalid ${label}. Check the example and remove extra spaces or unsupported characters.`);
  }
  function date(value, label) {
    const t = Date.parse(typeof value === 'string' ? value : '');
    check(typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(t) &&
      new Date(t).toISOString().slice(0, 10) === value, `${label} must be a real YYYY-MM-DD date.`);
    return t;
  }
  function list(value, limit, field, min = 0) {
    check(Array.isArray(value) && value.length >= min && value.length <= limit,
      `${field} must have ${min} to ${limit} entries.`);
  }

  // Use one stable ID per original finding. Never attempt fuzzy matching.
  function index(input) {
    shape(input, 'version name asOf findings records reviews', 'Dataset');
    check(input.version === 1, 'Expected version 1.');
    string(input.name, 'dataset name');
    const asOf = date(input.asOf, 'asOf');
    list(input.findings, 100000, 'findings', 1);
    list(input.records, 300000, 'records');
    list(input.reviews, 128, 'reviews');

    const byId = new Map();
    input.findings.forEach((f, i) => {
      const row = `findings[${i}]`;
      shape(f, 'id service control opened scope weight', row);
      string(f.id, row + '.id', true);
      string(f.service, row + '.service');
      string(f.control, row + '.control');
      string(f.scope, row + '.scope', true);
      integer(f.weight, 1, 5, row + '.weight');
      check(date(f.opened, row + '.opened') < asOf, row + ' must open before asOf.');
      check(!byId.has(f.id), row + ' duplicates a finding ID.');
      byId.set(f.id, { finding: f, records: [], latest: '' });
    });

    input.records.forEach((r, i) => {
      const row = `records[${i}]`;
      shape(r, 'id date scope outcome coverage', row);
      const item = byId.get(r.id);
      check(item, row + ' has an unknown finding ID.');
      string(r.scope, row + '.scope', true);
      check(['pass', 'fail', 'skip'].includes(r.outcome), row + ' needs pass, fail or skip.');
      check(['full', 'partial'].includes(r.coverage), row + ' needs full or partial coverage.');
      check(date(r.date, row + '.date') <= asOf && r.date > item.finding.opened,
        row + ' must fall after the original finding and on or before asOf.');
      item.records.push(r);
      if (r.date > item.latest) item.latest = r.date;
    });

    const ids = new Set();
    let links = 0;
    input.reviews.forEach((b, i) => {
      const row = `reviews[${i}]`;
      shape(b, 'id title minutes covers', row);
      string(b.id, row + '.id', true);
      string(b.title, row + '.title');
      check(!ids.has(b.id), row + ' duplicates a review ID.');
      ids.add(b.id);
      integer(b.minutes, 1, 480, row + '.minutes');
      list(b.covers, byId.size, row + '.covers', 1);
      links += b.covers.length;
      check(links <= 500000, 'Maximum of 500,000 review links exceeded.');
      check(b.covers.every(id => byId.has(id)) && new Set(b.covers).size === b.covers.length,
        row + ' has an unknown or duplicate finding ID.');
    });
    return { name: input.name, asOf: input.asOf, byId, reviews: input.reviews };
  }

  function classify(item, at, days) {
    const { finding, latest, records } = item;
    const group = records.filter(r => r.date === latest);
    const first = group[0];
    const age = first ? (at - Date.parse(latest)) / DAY : null;
    let reason;
    if (!first) reason = 'absent';
    else if (group.some(r => r.outcome !== first.outcome || r.scope !== first.scope ||
        r.coverage !== first.coverage)) reason = 'conflict';
    else if (first.scope !== finding.scope) reason = 'scope';
    else if (first.outcome === 'fail') reason = 'failed';
    else if (first.outcome === 'skip') reason = 'skipped';
    else if (first.coverage !== 'full') reason = 'partial';
    else if (age > days) reason = 'stale';
    else reason = 'passed';

    const status = reason === 'passed' ? 'verified' : reason === 'failed' ? 'open' : 'gap';
    const [label, explanation, action] = reasons[reason];
    return { ...finding, latest: latest || null, age, status, reason, label, explanation, action,
      latestHasFailure: group.some(r => r.outcome === 'fail') };
  }

  function assess(dataset, days = 14) {
    integer(days, 1, 365, 'days');
    const counts = { verified: 0, gap: 0, open: 0, naiveClosures: 0, unsupported: 0 };
    const rows = [];
    const at = Date.parse(dataset.asOf);
    for (const item of dataset.byId.values()) {
      const row = classify(item, at, days);
      rows.push(row);
      counts[row.status]++;
      // An intentionally simple comparison, not a model of any vendor.
      if (!row.latestHasFailure) {
        counts.naiveClosures++;
        if (row.status !== 'verified') counts.unsupported++;
      }
    }
    return { name: dataset.name, asOf: dataset.asOf, days, counts, rows };
  }

  const order = (a, b) => a.id === b.id ? 0 : a.id < b.id ? -1 : 1;

  // A gap is missed iff all of its candidate reviews are in the unchosen set.
  // Compute the sum of weights for every subset once (subset zeta transform).
  function exact(options, weights, minutes) {
    const masks = new Map();
    options.forEach((option, i) => {
      for (const id of option.covers) masks.set(id, (masks.get(id) || 0) | (1 << i));
    });
    const size = 1 << options.length;
    const missing = new Uint32Array(size);
    for (const [id, mask] of masks) missing[mask] += weights.get(id);
    for (let bit = 1; bit < size; bit <<= 1) {
      for (let mask = 0; mask < size; mask++) {
        if (mask & bit) missing[mask] += missing[mask ^ bit];
      }
    }
    const cost = new Uint32Array(size);
    const all = size - 1;
    let best = 0;
    for (let mask = 1; mask < size; mask++) {
      const bit = mask & -mask;
      cost[mask] = cost[mask ^ bit] + options[31 - Math.clz32(bit)].minutes;
      if (cost[mask] > minutes) continue;
      const diff = missing[all ^ best] - missing[all ^ mask];
      if (diff > 0 || (diff === 0 && cost[mask] < cost[best])) best = mask;
    }
    return options.filter((_, i) => best & (1 << i));
  }

  // Large inputs use marginal weight per minute. Compare with the best
  // feasible single review to guard against a very cheap low-value first pick.
  function approximate(options, weights, minutes) {
    const covered = new Set();
    const picked = [];
    let single = null, singleScore = 0, score = 0;
    for (;;) {
      let best = null, gain = 0;
      for (const option of options) {
        if (option.minutes > minutes) continue;
        let extra = 0;
        for (const id of option.covers) if (!covered.has(id)) extra += weights.get(id);
        if (!picked.length && (extra > singleScore ||
            (extra === singleScore && option.minutes < single.minutes))) {
          single = option;
          singleScore = extra;
        }
        if (extra && (!best || extra * best.minutes > gain * option.minutes)) {
          best = option;
          gain = extra;
        }
      }
      if (!best) break;
      picked.push(best);
      best.covers.forEach(id => covered.add(id));
      minutes -= best.minutes;
      score += gain;
    }
    if (single && (singleScore > score || (singleScore === score &&
        single.minutes < picked.reduce((sum, p) => sum + p.minutes, 0)))) return [single];
    return picked;
  }

  function plan(assessment, reviews, minutes = 45) {
    integer(minutes, 0, 480, 'minutes');
    const weights = new Map();
    let totalWeight = 0;
    for (const row of assessment.rows) {
      if (row.status !== 'gap') continue;
      weights.set(row.id, row.weight);
      totalWeight += row.weight;
    }
    const options = reviews.filter(r => r.minutes <= minutes)
      .map(r => ({ ...r, covers: r.covers.filter(id => weights.has(id)) }))
      .filter(r => r.covers.length).sort(order);
    const isExact = options.length <= 16;
    const selected = (isExact ? exact : approximate)(options, weights, minutes);
    const covered = new Set();
    let used = 0, score = 0;
    const picks = selected.map(review => {
      const added = review.covers.filter(id => !covered.has(id));
      for (const id of added) {
        covered.add(id);
        score += weights.get(id);
      }
      used += review.minutes;
      return { ...review, added };
    });
    return { method: isExact ? 'exact' : 'estimated', minutes, used, score, totalWeight,
      picks, covered: [...covered].sort(), remaining: [...weights.keys()].filter(id => !covered.has(id)).sort() };
  }

  function report(dataset, days, minutes) {
    const assessment = assess(dataset, days);
    return { version: 1, ...assessment, plan: plan(assessment, dataset.reviews, minutes) };
  }

  const api = { index, assess, plan, report, reasons, MAX_BYTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ledger = api;
})(globalThis);
