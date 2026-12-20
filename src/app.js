/* global Ledger, CAMPUS */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const icon = name => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const labels = { verified: 'Verified', gap: 'Evidence gap', open: 'Still open' };
  const date = s => new Date(s).toLocaleDateString('en-GB',
    { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const num = n => n.toLocaleString('en-GB');
  const pill = key => `<span class="pill ${key}">${labels[key]}</span>`;
  const priorities = { gap: 1, open: 2, verified: 3 };
  const perPage = 8;
  let dataset, assessment, sorted, plan, days, minutes, filter, page;
  let sample = true;

  function arrange(data, isSample) {
    dataset = data;
    sample = isSample;
    days = 14;
    minutes = 45;
    filter = 'all';
    $('query').value = '';
    $('slider').max = Math.max(90, Math.min(480, data.reviews.reduce((t, b) => t + b.minutes, 0)));
    if (sample) $('slider').max = 90;
    $('slider').value = minutes;
    $('max').textContent = $('slider').max + ' min';
    $('dataset').textContent = data.name;
    $('date').textContent = date(data.asOf);
    $('source').textContent = isSample ? 'Sample data' : 'Local data';
    refresh();
  }

  function refresh() {
    assessment = Ledger.assess(dataset, days);
    sorted = assessment.rows.slice().sort((a, b) => priorities[a.status] - priorities[b.status] ||
      b.weight - a.weight || a.id.localeCompare(b.id, 'en'));
    $('total').textContent = num(sorted.length);
    $('rule').innerHTML = icon('tune') + `${days}-day policy`;
    page = 0;
    drawFlow();
    updatePlan();
    table();
  }

  // Each ribbon has the same width at both ends. Its thickness is proportional
  // to the count; clickable labels are kept legible even for very small groups.
  function drawFlow() {
    const { counts: c, rows } = assessment;
    const keys = Object.keys(labels);
    const colours = ['#56d8bd', '#ffbc5b', '#ff8583'];
    const total = rows.length;
    const heights = keys.map(k => c[k] * 96 / total);
    const source = [37, 39 + heights[0], 41 + heights[0] + heights[1]];
    const ends = [29, 87, 145];
    // Single-category runs get a shorter overall stack to fit the end lanes.
    const factor = Math.min(1, 49 / Math.max(...heights));
    const bands = keys.map((k, i) => {
      if (!c[k]) return '';
      const h = heights[i] * factor;
      const left = 87 + (source[i] - 87) * factor;
      const right = ends[i] - h / 2;
      return `<defs><linearGradient id="g${i}"><stop stop-color="#6f89ff" stop-opacity=".85"/>
        <stop offset=".95" stop-color="${colours[i]}" stop-opacity=".9"/></linearGradient></defs>
        <path d="M4 ${left} C120 ${left},130 ${right},250 ${right}v${h}
          C130 ${right + h},120 ${left + h},4 ${left + h}Z" fill="url(#g${i})"/>
        <rect x="248" y="${right - 1}" width="5" height="${h + 2}" rx="2" fill="${colours[i]}"/>`;
    }).join('');
    const numberSize = total > 9999 ? '19px' : total > 999 ? '24px' : total > 99 ? '29px' : '';
    $('chart').innerHTML = `<div class="quantity"><strong style="font-size:${numberSize}">${num(total)}</strong><span>Findings</span></div>
      <svg class="stream" viewBox="0 0 254 174" preserveAspectRatio="none" aria-hidden="true">
        ${bands}<rect x="0" y="${87 - 50 * factor}" width="6" height="${100 * factor}" rx="2" fill="#9eb2ff"/>
      </svg><div>${keys.map(k => `<button class="flow-row ${k}" data-focus="${k}" aria-label="Show ${c[k]} ${labels[k]} findings">
        <span class="mark">${icon(k)}</span>${labels[k]}<b style="font-size:${c[k] >= 10000 ? '13px' : c[k] > 999 ? '15px' : ''}">${num(c[k])}</b></button>`).join('')}</div>`;
    $('compare').innerHTML = `<b>${num(c.naiveClosures)}</b> without a repeat failure. <b>${num(c.verified)}</b> verified. <b>${num(c.unsupported)}</b> need more evidence.`;
  }

  function updatePlan() {
    minutes = Number($('slider').value);
    $('slider').style.setProperty('--pct', (100 * minutes / Number($('slider').max)) + '%');
    $('mins').textContent = minutes + ' min';
    plan = Ledger.plan(assessment, dataset.reviews, minutes);
    const gap = assessment.counts.gap;
    $('preview').innerHTML = `<div class="summary"><strong>${num(plan.covered.length)} <span>/</span> ${num(gap)}</strong> gaps in plan</div>` +
      (plan.picks.length ? plan.picks.slice(0, 2).map(b =>
        `<div class="item"><span>${esc(b.title)}</span><span>${b.minutes} min</span></div>`).join('') +
        (plan.picks.length > 2 ? `<small>+ ${plan.picks.length - 2} more</small>` : '') :
        `<p>${gap ? 'No matching review fits this budget.' : 'No evidence gaps to review.'}</p>`);
  }

  function table() {
    const q = $('query').value.toLowerCase().trim();
    const matches = sorted.filter(r => (filter === 'all' || r.status === filter) &&
      (!q || [r.id, r.service, r.control, r.label, r.scope].some(s => s.toLowerCase().includes(q))));
    const start = page * perPage;
    const end = Math.min(matches.length, start + perPage);
    $('filters').innerHTML = Object.entries({ all: 'All', gap: 'Evidence gaps', open: 'Still open', verified: 'Verified' })
      .map(([k, v]) => `<button data-filter="${k}" aria-pressed="${filter === k}">${v}</button>`).join('');
    $('rows').innerHTML = matches.slice(start, end).map(r =>
      `<tr data-row="${r.id}"><td><button class="name" data-detail="${r.id}"><code>${r.id}</code>${esc(r.control)}</button></td>
        <td>${esc(r.service)}</td><td><span class="weight" aria-label="Weight ${r.weight} of 5">
        ${[1,2,3,4,5].map(i => `<i class="${i <= r.weight ? 'on' : ''}"></i>`).join('')}<span>${r.weight}</span></span></td>
        <td>${pill(r.status)}</td><td>${r.label}</td><td>${icon('chevron')}</td></tr>`).join('') ||
      '<tr><td class="empty" colspan="6">No matches. <button class="link" data-focus="all">Clear filters</button></td></tr>';
    $('matches').textContent = matches.length ? `${num(start + 1)}–${num(end)} of ${num(matches.length)} findings` : '0 findings';
    $('prev').disabled = page === 0;
    $('next').disabled = end >= matches.length;
  }

  function modal(title, html) {
    $('modalTitle').textContent = title;
    $('body').innerHTML = html;
    if (!$('modal').open) $('modal').showModal();
    $('modal').scrollTop = 0;
    $('modal').querySelector('.close').focus({ preventScroll: true });
  }
  function details(id, back = false) {
    const r = assessment.rows.find(row => row.id === id);
    const history = dataset.byId.get(id).records.slice().sort((a, b) => b.date.localeCompare(a.date));
    const latest = r.age === null ? 'No follow-up record' : `${r.age} days old · limit ${days} days`;
    modal(r.control, `<div class="spread"><span><code>${id}</code> · ${esc(r.service)}</span>${pill(r.status)}</div>
      <div class="well"><h3>${r.label}</h3><p>${r.explanation}</p><p><strong>Next step</strong> · ${r.action}</p></div>
      <p>Weight ${r.weight}/5 · ${latest}</p>
      <h3>Evidence history</h3>
      ${history.map(h => `<div class="record spread"><span>${date(h.date)}</span>
        <strong>${h.outcome === 'skip' ? 'SKIPPED' : h.outcome.toUpperCase() + ' · ' + h.coverage}</strong><code>${h.scope}</code></div>`).join('')}
      <div class="record spread"><span>${date(r.opened)}</span><strong>Original finding</strong><code>${r.scope}</code></div>
      <div class="actions">${back ? '<button class="btn" data-panel="plan">Back to plan</button>' :
        '<button class="btn" data-panel="policy">Review policy</button>'}
        ${r.status === 'gap' && !back ? '<button class="btn primary" data-panel="plan">View review plan</button>' : ''}</div>`);
  }

  function links(ids) {
    return ids.slice(0, 24).map(id => `<button class="link" data-return="${id}">${id}</button>`).join('') +
      (ids.length > 24 ? ` + ${num(ids.length - 24)} more in the report` : '');
  }

  function showPlan() {
    modal('Review plan', `<div class="spread"><strong>${plan.used} of ${minutes} min allocated</strong>
      <span class="label">${plan.method === 'exact' ? 'Exact optimum' : 'Estimated plan'}</span></div>
      <p>${num(plan.covered.length)} of ${num(assessment.counts.gap)} evidence gaps · ${num(plan.score)} of ${num(plan.totalWeight)} weight points</p>
      <div class="well">The planner maximises the total weight of distinct gaps you can review. A review may provide new information. It never changes a verdict.</div>
      ${plan.picks.map((b, i) => `<h3>${i + 1}. ${esc(b.title)} · ${b.minutes} min</h3>
        <p>${num(b.added.length)} new gaps · ${num(b.covers.length - b.added.length)} already included</p>
        ${links(b.covers)}`).join('') || '<p>No eligible reviews fit the current budget.</p>'}
      <h3>Outside the plan · ${num(plan.remaining.length)}</h3>
      ${links(plan.remaining) || 'All evidence gaps are included.'}
      <div class="actions"><button class="btn" data-action="adjust">Adjust minutes</button>
        <button class="btn primary" data-panel="export">Export report</button></div>`);
  }

  function showPolicy() {
    modal('Evidence policy', `<p>A finding needs an explicit full pass on the same scope. Only the latest day is decisive. An older pass cannot override a newer skip.</p>
      <form id="ageForm"><label class="field">Maximum age in days <input id="age" type="number" min="1" max="365" required value="${days}"></label>
      <p id="sensitivity" class="well" aria-live="polite"></p>
      <p>The limit includes the last day and is measured from ${date(dataset.asOf)}. Changing it recalculates the entire review.</p>
      <div class="actions"><button class="btn primary" type="submit">Apply policy</button><button type="button" class="btn" data-panel="method">Read the rules</button></div></form>`);
    function sensitivity() {
      const n = Number($('age').value);
      if (!$('age').checkValidity()) {
        $('sensitivity').textContent = 'Choose a whole number between 1 and 365.';
        return;
      }
      const count = assessment.rows.filter(r => (r.reason === 'stale' || r.reason === 'passed') && r.age <= n).length;
      $('sensitivity').textContent = `With this policy, ${num(count)} of ${num(sorted.length)} findings would be verified. Current total — ${num(assessment.counts.verified)}.`;
    }
    $('age').oninput = sensitivity;
    sensitivity();
    $('ageForm').onsubmit = e => {
      e.preventDefault();
      days = Number($('age').value);
      refresh();
      $('modal').close();
    };
  }

  function showMethod() {
    modal('How it works', `<p>Retest Ledger reviews existing records. It never checks a live service. The included campus dataset is fictional.</p>
      <h3>Read the flow</h3><p>Each ribbon represents a share of the original findings. Select an outcome to see the records behind it.</p>
      <h3>Decide what the evidence supports</h3>
      <p>Group records by finding ID and use the latest day. Missing records, conflicting results and changed scope block verification. An in-scope failure stays open, even with partial coverage. Skips, partial passes and expired passes leave a gap. Only a recent full pass in the original scope is verified.</p>
      <p>The comparison counts findings with no failure on the latest day, including those with no record at all. It shows the cost of relying on absence alone.</p>
      <h3>Use the review budget</h3><p>Weights from 1 to 5 represent review importance set by the dataset owner. A gap counts once even when several reviews cover it. Up to 16 eligible reviews, the planner searches every combination. For larger sets it estimates a plan by weighing extra coverage per minute.</p>
      <h3>Keep data local</h3><p>Use authorised, anonymised records only. Refreshing discards imported data. Reports contain case details, so store them privately.</p>
      <div class="actions"><button class="btn" data-panel="policy">Review policy</button><button class="btn primary" data-panel="import">Try another dataset</button></div>`);
  }

  function showImport() {
    modal('Import a dataset', `<p>Choose a version 1 JSON file up to 64 MiB with original findings, retest records and review options. Download the example to see the exact fields.</p>
      <div class="well">Use anonymous records you are authorised to review. Skip names, raw logs, addresses and secrets. Files are read in this tab only.</div>
      <label class="field">Local JSON file <input id="file" type="file" accept=".json,application/json"></label>
      <p id="error" role="alert"></p>
      <div class="actions"><button class="btn primary" id="load" disabled>Load dataset</button>
        <button class="btn" data-action="example">Download example</button></div>
      ${sample ? '' : '<div class="actions"><button class="link" data-action="reset">Restore sample data</button></div>'}`);
    const file = $('file'), load = $('load'), error = $('error');
    error.textContent = '';
    file.onchange = () => { load.disabled = !file.files.length; error.textContent = ''; };
    load.onclick = async () => {
      const f = file.files[0];
      load.disabled = file.disabled = true;
      try {
        if (f.size > Ledger.MAX_BYTES) throw new Error('The input exceeds 64 MiB.');
        let contents;
        try {
          contents = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
        } catch {
          throw new Error('Choose a readable UTF-8 JSON file.');
        }
        if (!file.isConnected || !$('modal').open) return;
        const next = Ledger.index(JSON.parse(contents));
        arrange(next, false);
        $('modal').close();
      } catch (e) {
        error.textContent = e instanceof SyntaxError ? 'Invalid JSON. Check the example and try again.' : e.message;
        load.disabled = file.disabled = false;
      }
    };
  }

  function save(name, value) {
    const href = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
  }

  function showExport() {
    modal('Export report', `<p>The JSON report includes <strong>all ${num(sorted.length)} findings</strong>, evidence decisions and next steps, plus the ${days}-day policy and ${minutes}-minute plan. Search and table filters do not limit this file.</p>
      <div class="well">This download can include private service labels. Keep it with your authorised review records.</div>
      <button class="btn primary" data-action="download">${icon('down')}Download JSON</button>`);
  }

  const panels = { method: showMethod, policy: showPolicy, plan: showPlan, import: showImport, export: showExport };
  const actions = {
    example: () => save('campus.json', CAMPUS),
    reset: () => { arrange(Ledger.index(CAMPUS), true); $('modal').close(); },
    adjust: () => { $('modal').close(); $('slider').focus(); },
    download: () => { save('retest-report-' + dataset.asOf + '.json', { version: 1, ...assessment, plan }); $('modal').close(); }
  };
  document.addEventListener('click', event => {
    const el = event.target.closest('button, tr[data-row]');
    if (!el) return;
    const d = el.dataset;
    if (d.panel) panels[d.panel]();
    else if (d.action) actions[d.action]();
    else if (d.detail || d.row || d.return) details(d.detail || d.row || d.return, !!d.return);
    else if (d.filter || d.focus) {
      filter = d.filter || d.focus;
      page = 0;
      if (d.focus) $('query').value = '';
      table();
      if (d.focus) {
        location.hash = 'findings';
        $('findings').scrollIntoView();
      }
      $('filters').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    }
  });
  $('slider').oninput = updatePlan;
  $('query').oninput = () => { page = 0; table(); };
  $('prev').onclick = () => { page--; table(); };
  $('next').onclick = () => { page++; table(); };
  $('modal').querySelector('.close').onclick = () => $('modal').close();
  function navigation() {
    const findings = location.hash === '#findings';
    $(findings ? 'homeLink' : 'findingLink').removeAttribute('aria-current');
    $(findings ? 'findingLink' : 'homeLink').setAttribute('aria-current', 'page');
  }
  window.addEventListener('hashchange', navigation);
  navigation();
  arrange(Ledger.index(CAMPUS), true);
})();
