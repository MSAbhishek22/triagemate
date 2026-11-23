/* TriageMate app — wires the core to the page. Browser only. */
(function () {
  'use strict';
  const core = window.TriageCore;
  const data = window.TriageData;

  const $ = (id) => document.getElementById(id);
  const els = {
    form: $('triage-form'), input: $('repo-input'), runBtn: $('run-btn'),
    sampleBtn: $('sample-btn'), status: $('app-status'),
    results: $('results'), summary: $('summary-strip'), board: $('board'),
    planPanel: $('plan-panel'), planList: $('plan-list'),
    chosenCount: $('chosen-count'), copyPlan: $('copy-plan'), downloadPlan: $('download-plan'),
    tickAll: $('tick-all'), tickNone: $('tick-none'),
    filters: $('filters')
  };

  const state = {
    repoFull: null, rows: [], plan: [], chosen: new Set(),
    filter: 'all', loading: false, sample: false
  };

  const FILTERS = [
    ['all', 'Everything'],
    ['bug', 'Bugs'],
    ['missing', 'Missing basics'],
    ['dup', 'Likely duplicates'],
    ['stale', 'Stale'],
    ['unlabelled', 'Unlabelled']
  ];

  /* ---------- small helpers ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function setStatus(text, kind) {
    els.status.textContent = text || '';
    els.status.dataset.kind = kind || '';
    els.status.hidden = !text;
  }

  async function copyText(text, btn, doneLabel) {
    const original = btn.textContent;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = doneLabel;
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); btn.textContent = doneLabel; }
      catch (e2) { btn.textContent = 'Copy failed — select the text by hand'; }
      ta.remove();
    }
    setTimeout(() => { btn.textContent = original; }, 1800);
  }

  function saveTicks() {
    if (!state.repoFull) return;
    try { localStorage.setItem('triagemate:' + state.repoFull, JSON.stringify(Array.from(state.chosen))); } catch (e) { /* private mode */ }
  }
  function loadTicks(repoFull) {
    try {
      const raw = localStorage.getItem('triagemate:' + repoFull);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch (e) { return new Set(); }
  }

  /* ---------- running a pass ---------- */

  async function run(repoStr) {
    const parsed = core.parseRepoInput(repoStr);
    if (!parsed) { setStatus('That does not look like a repository. Use the shape owner/repo, or paste a GitHub link.', 'error'); return; }
    if (state.loading) return;
    state.loading = true;
    els.runBtn.disabled = true;
    setStatus('Reading ' + parsed.full + ' from GitHub — the least-recently-updated open issues first…', 'busy');
    try {
      const out = await data.fetchRepoIssues(parsed.owner, parsed.repo);
      present(out, false);
    } catch (err) {
      setStatus(err.message || 'Something went wrong reading that repository.', 'error');
    } finally {
      state.loading = false;
      els.runBtn.disabled = false;
    }
  }

  async function runSample() {
    if (state.loading) return;
    state.loading = true;
    setStatus('Loading the captured sample…', 'busy');
    try {
      const out = await data.loadSample();
      present(out, true);
    } catch (err) {
      setStatus(err.message || 'The sample could not be loaded.', 'error');
    } finally { state.loading = false; }
  }

  function present(out, isSample) {
    const now = Date.now();
    state.repoFull = out.repo.full;
    state.sample = isSample;
    state.rows = core.analyse(out.issues, now);
    state.plan = core.buildPlan(state.rows, now);
    state.chosen = loadTicks(out.repo.full);
    // keep only ticks that still exist in this plan
    state.chosen = new Set(Array.from(state.chosen).filter(id => state.plan.some(a => a.id === id)));
    state.filter = 'all';
    renderSummary(out, isSample);
    renderFilters();
    renderBoard();
    renderPlan();
    els.results.hidden = false;
    setStatus(
      isSample
        ? 'Sample loaded — real issues captured from tailwindlabs/tailwindcss on 23 Nov 2026. This is not live data.'
        : out.partial
          ? 'Done. ' + out.issues.length + ' open issues read from ' + out.repo.full + ' — only part of the pile: the scan stopped at its page limit before reaching the rest, so some open issues are not shown.'
          : 'Done. ' + out.issues.length + ' open issues read from ' + out.repo.full + ', fetched just now from the GitHub API.',
      isSample ? 'sample' : 'ok');
    els.results.scrollIntoView({ behavior: document.body.classList.contains('low-motion') ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- rendering ---------- */

  function renderSummary(out, isSample) {
    const s = core.summarize(state.rows);
    const cell = (n, label) => '<div class="sum-cell"><span class="sum-num">' + n + '</span><span class="sum-label">' + label + '</span></div>';
    els.summary.innerHTML =
      '<div class="sum-head"><strong>' + esc(out.repo.full) + '</strong>' +
      (isSample ? '<span class="tag tag-sample">captured sample · 23 Nov 2026</span>' : '<span class="tag tag-live">live · GitHub API</span>') +
      '</div><div class="sum-grid">' +
      cell(s.total, 'issues read') +
      cell(s.byType.bug, 'look like bugs') +
      cell(s.unlabelled, 'have no label') +
      cell(s.missingBasics, 'bug reports missing basics') +
      cell(s.duplicates, 'likely duplicates') +
      cell(s.stale, 'stale (90+ days quiet)') +
      '</div>';
  }

  function renderFilters() {
    els.filters.innerHTML = FILTERS.map(([key, label]) =>
      '<button type="button" class="chip' + (state.filter === key ? ' chip-on' : '') + '" data-filter="' + key + '">' + label + '</button>'
    ).join('');
  }

  function rowMatches(row) {
    switch (state.filter) {
      case 'bug': return row.type === 'bug';
      case 'missing': return row.missing.length > 0;
      case 'dup': return !!row.duplicate;
      case 'stale': return row.stale.band === 'stale' || row.stale.band === 'ancient';
      case 'unlabelled': return core.labelNames(row.issue).length === 0;
      default: return true;
    }
  }

  const TYPE_TAG = { bug: 'bug', feature: 'feature', question: 'question', docs: 'docs', other: 'needs a look' };

  function renderBoard() {
    const rows = state.rows.filter(rowMatches);
    if (!rows.length) {
      els.board.innerHTML = '<p class="empty-note">Nothing in this view. Try another filter above.</p>';
      return;
    }
    els.board.innerHTML = rows.map(row => {
      const i = row.issue;
      const labels = core.labelNames(i);
      return '<article class="card">' +
        '<div class="card-top">' +
          '<span class="tag tag-' + row.type + '">' + TYPE_TAG[row.type] + '</span>' +
          '<span class="card-num">#' + i.number + '</span>' +
          '<span class="card-stale stale-' + row.stale.band + '">' + row.stale.band + ' · ' + row.stale.days + 'd quiet</span>' +
          '<span class="card-score" title="Priority score — the reasons are listed on the card">rank score ' + row.priority.score + '</span>' +
        '</div>' +
        '<h3 class="card-title"><a href="' + esc(i.html_url) + '" target="_blank" rel="noopener">' + esc(i.title) + '</a></h3>' +
        '<p class="card-meta">opened by ' + esc(i.user.login) + ' · ' + (i.comments || 0) + ' comments' +
          (labels.length ? ' · labels: ' + esc(labels.join(', ')) : ' · no labels') + '</p>' +
        '<p class="card-why"><span class="why-label">Why this read:</span> ' + esc(row.signals.join('; ')) + '</p>' +
        (row.missing.length ? '<p class="card-warn">Missing basics: ' + esc(row.missing.join(', ')) + '</p>' : '') +
        (row.duplicate ? '<p class="card-warn">Reads like <a href="https://github.com/' + esc(state.repoFull) + '/issues/' + row.duplicate.number + '" target="_blank" rel="noopener">#' + row.duplicate.number + '</a> — ' + esc(row.duplicate.title) + '</p>' : '') +
        '<p class="card-why"><span class="why-label">Why this rank:</span> ' + esc(row.priority.reasons.join('; ')) + '</p>' +
      '</article>';
    }).join('');
  }

  function renderPlan() {
    if (!state.plan.length) {
      els.planList.innerHTML = '<p class="empty-note">No actions suggested for this set of issues.</p>';
    } else {
      els.planList.innerHTML = state.plan.map(a =>
        '<div class="plan-row' + (state.chosen.has(a.id) ? ' plan-on' : '') + '">' +
          '<label class="plan-check">' +
            '<input type="checkbox" data-action="' + esc(a.id) + '"' + (state.chosen.has(a.id) ? ' checked' : '') + '>' +
            '<span class="plan-text">' + esc(a.text) + '</span>' +
            (state.chosen.has(a.id) ? '<span class="stamp" aria-hidden="true">queued</span>' : '') +
          '</label>' +
          (a.detail ? '<p class="plan-detail">' + esc(a.detail) + '</p>' : '') +
          (a.reply ? '<div class="plan-reply"><pre>' + esc(a.reply) + '</pre><button type="button" class="mini-btn" data-copy-reply="' + esc(a.id) + '">Copy reply</button></div>' : '') +
        '</div>'
      ).join('');
    }
    els.chosenCount.textContent = state.chosen.size + ' of ' + state.plan.length + ' actions ticked';
  }

  /* ---------- events ---------- */

  els.form.addEventListener('submit', (e) => { e.preventDefault(); run(els.input.value); });
  els.sampleBtn.addEventListener('click', runSample);

  document.querySelectorAll('[data-repo-chip]').forEach(btn => {
    btn.addEventListener('click', () => { els.input.value = btn.dataset.repoChip; run(btn.dataset.repoChip); });
  });

  els.filters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    renderFilters(); renderBoard();
  });

  els.planList.addEventListener('change', (e) => {
    const box = e.target.closest('[data-action]');
    if (!box) return;
    if (box.checked) state.chosen.add(box.dataset.action); else state.chosen.delete(box.dataset.action);
    saveTicks(); renderPlan();
  });

  els.planList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy-reply]');
    if (!btn) return;
    const action = state.plan.find(a => a.id === btn.dataset.copyReply);
    if (action && action.reply) copyText(action.reply, btn, 'Copied');
  });

  els.tickAll.addEventListener('click', () => { state.plan.forEach(a => state.chosen.add(a.id)); saveTicks(); renderPlan(); });
  els.tickNone.addEventListener('click', () => { state.chosen.clear(); saveTicks(); renderPlan(); });

  els.copyPlan.addEventListener('click', () => {
    if (!state.plan.length) return;
    copyText(core.planToMarkdown(state.repoFull, state.rows, state.plan, state.chosen), els.copyPlan, 'Copied');
  });

  els.downloadPlan.addEventListener('click', () => {
    if (!state.plan.length) return;
    const md = core.planToMarkdown(state.repoFull, state.rows, state.plan, state.chosen);
    const blob = new Blob([md], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'triage-plan-' + state.repoFull.replace('/', '-') + '.md';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  /* ---------- hero tilt + motion toggle ---------- */

  const stack = $('card-stack');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function motionAllowed() { return !document.body.classList.contains('low-motion') && !reduceMotion.matches; }
  if (stack) {
    stack.addEventListener('pointermove', (e) => {
      if (!motionAllowed() || e.pointerType === 'touch') return;
      const r = stack.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      stack.style.transform = 'rotateY(' + (x * 6).toFixed(2) + 'deg) rotateX(' + (-y * 6).toFixed(2) + 'deg)';
    });
    stack.addEventListener('pointerleave', () => { stack.style.transform = ''; });
  }

  const motionBtn = $('motion-toggle');
  function syncMotionBtn() { motionBtn.setAttribute('aria-pressed', document.body.classList.contains('low-motion') ? 'true' : 'false'); motionBtn.textContent = document.body.classList.contains('low-motion') ? 'Motion: low' : 'Motion: full'; }
  if (reduceMotion.matches) document.body.classList.add('low-motion');
  syncMotionBtn();
  motionBtn.addEventListener('click', () => { document.body.classList.toggle('low-motion'); if (stack) stack.style.transform = ''; syncMotionBtn(); });
})();
