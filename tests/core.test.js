/* TriageMate core tests — run: node tests/core.test.js
   The fixture is REAL issues captured from the GitHub API
   (tailwindlabs/tailwindcss, 23 Nov 2026) — see fixture-issues.json.
   A few small hand-made cases test single rules; they are marked as such. */
'use strict';
const assert = require('assert');
const core = require('../js/core.js');
const fixture = require('./fixture-issues.json');

const NOW = new Date('2026-11-23T00:00:00Z').getTime();
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; }
}
const byNumber = {};
fixture.issues.forEach(function (i) { byNumber[i.number] = i; });

console.log('parseRepoInput');
check('plain owner/repo', () => {
  assert.deepStrictEqual(core.parseRepoInput('tailwindlabs/tailwindcss'), { owner: 'tailwindlabs', repo: 'tailwindcss', full: 'tailwindlabs/tailwindcss' });
});
check('full URL', () => {
  assert.strictEqual(core.parseRepoInput('https://github.com/vuejs/core').full, 'vuejs/core');
});
check('URL with trailing path (an issue link)', () => {
  assert.strictEqual(core.parseRepoInput('https://github.com/vuejs/core/issues/123').full, 'vuejs/core');
});
check('junk returns null', () => {
  assert.strictEqual(core.parseRepoInput('justoneword'), null);
  assert.strictEqual(core.parseRepoInput(''), null);
  assert.strictEqual(core.parseRepoInput('   '), null);
});

console.log('classify — pinned to real fixture issues');
check('#17246 "CLI Watch never end" is a bug', () => {
  assert.strictEqual(core.classify(byNumber[17246]).type, 'bug');
});
check('#17958 "Error: Cannot find module" is a bug', () => {
  assert.strictEqual(core.classify(byNumber[17958]).type, 'bug');
});
check('#17412 version-tagged rebuild loop is a bug and names the version signal', () => {
  const c = core.classify(byNumber[17412]);
  assert.strictEqual(c.type, 'bug');
  assert.ok(c.signals.some(s => s.includes('version')), 'expected a version signal, got: ' + c.signals.join('; '));
});
check('#17646 has no clear signal and is honestly "other"', () => {
  const c = core.classify(byNumber[17646]);
  assert.strictEqual(c.type, 'other');
  assert.ok(c.signals[0].includes('no clear signal'));
});
check('an existing label wins over the text (hand-made case)', () => {
  const c = core.classify({ title: 'A calm neutral title', body: '', labels: [{ name: 'bug' }] });
  assert.strictEqual(c.type, 'bug');
  assert.ok(c.signals[0].includes('already labelled'));
});
check('a how-to title is a question (hand-made case)', () => {
  assert.strictEqual(core.classify({ title: 'How to use the CLI with a monorepo?', body: '', labels: [] }).type, 'question');
});
check('a feature request is a feature (hand-made case)', () => {
  assert.strictEqual(core.classify({ title: 'Feature request: add support for RTL layouts', body: '', labels: [] }).type, 'feature');
});

console.log('missingInfo');
check('#16531 is missing exactly 2 basics', () => {
  assert.strictEqual(core.missingInfo(byNumber[16531]).length, 2);
});
check('#16418 has all the basics (missing 0)', () => {
  assert.strictEqual(core.missingInfo(byNumber[16418]).length, 0);
});
check('a near-empty bug report misses everything (hand-made case)', () => {
  const m = core.missingInfo({ title: 'It broke', body: 'broken', labels: [] });
  assert.ok(m.includes('steps to reproduce'));
  assert.ok(m.includes('the version it happens on'));
  assert.ok(m.some(x => x.includes('fuller description')));
});
check('reply draft names the missing pieces', () => {
  const d = core.replyDraft(byNumber[16531], core.missingInfo(byNumber[16531]));
  assert.ok(d.includes('steps') || d.includes('version') || d.includes('system'));
  assert.ok(d.length > 60);
});

console.log('findDuplicates');
check('near-identical titles are linked (hand-made pair)', () => {
  const pair = [
    { number: 1, title: 'App crashes on startup when config file is missing' },
    { number: 2, title: 'App crashes on startup if config file missing' },
    { number: 3, title: 'Add dark mode to settings page' }
  ];
  const dups = core.findDuplicates(pair);
  assert.ok(dups.has(1) && dups.get(1).number === 2);
  assert.ok(!dups.has(3));
});
check('the real fixture set has no duplicates over the bar', () => {
  assert.strictEqual(core.findDuplicates(fixture.issues).size, 0);
});

console.log('staleness bands (fixed clock)');
check('band edges', () => {
  const mk = days => ({ updated_at: new Date(NOW - days * 86400000).toISOString() });
  assert.strictEqual(core.staleness(mk(10), NOW).band, 'fresh');
  assert.strictEqual(core.staleness(mk(45), NOW).band, 'quiet');
  assert.strictEqual(core.staleness(mk(200), NOW).band, 'stale');
  assert.strictEqual(core.staleness(mk(500), NOW).band, 'ancient');
});

console.log('analyse + summarize on the real fixture (fixed clock)');
const rows = core.analyse(fixture.issues, NOW);
check('rows come back sorted by priority, highest first', () => {
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].priority.score >= rows[i].priority.score);
});
check('every row carries reasons a maintainer can check', () => {
  rows.forEach(r => assert.ok(r.priority.reasons.length > 0, '#' + r.issue.number + ' has no reasons'));
});
check('summary counts match the verified probe run', () => {
  const s = core.summarize(rows);
  assert.strictEqual(s.total, 16);
  assert.strictEqual(s.byType.bug, 14);
  assert.strictEqual(s.unlabelled, 7);
  assert.strictEqual(s.stale, 15);
  assert.strictEqual(s.missingBasics, 4);
});

console.log('buildPlan + export');
const plan = core.buildPlan(rows, NOW);
check('plan suggests the bug label for unlabelled bug #15192', () => {
  assert.ok(plan.some(a => a.id === 'label-15192' && a.text.includes('"bug"')));
});
check('plan includes a reply action with a draft for a report missing basics', () => {
  const a = plan.find(x => x.kind === 'reply' && x.reply);
  assert.ok(a, 'no reply action with a draft');
  assert.ok(a.reply.includes('could you add'));
});
check('markdown export contains ticked actions only', () => {
  const chosen = new Set([plan[0].id]);
  const md = core.planToMarkdown('tailwindlabs/tailwindcss', rows, plan, chosen);
  assert.ok(md.includes(plan[0].text));
  assert.ok(!md.includes(plan[1].text) || plan[1].id === plan[0].id);
  assert.ok(md.startsWith('# Triage plan — tailwindlabs/tailwindcss'));
});

console.log('\n' + passed + ' checks passed' + (process.exitCode ? ' — WITH FAILURES' : ''));

/* ---------- data layer: fetchRepoIssues paging (synthetic paged fixture) ----------
   Hand-made page payloads in the GitHub issues endpoint's shape — the endpoint
   mixes pull requests into the issues list, which is the case these checks pin.
   The pages are a test fixture only; the app itself always fetches live. */
const TriageData = require('../js/data.js').TriageData;

function ghItem(n, isPR) {
  const item = {
    number: n, title: (isPR ? 'Pull request ' : 'Issue ') + n, body: 'body ' + n,
    labels: [], created_at: '2024-01-01T00:00:00Z', updated_at: '2024-01-02T00:00:00Z',
    comments: 0, user: { login: 'someone' }, state: 'open',
    html_url: 'https://github.com/o/r/issues/' + n
  };
  if (isPR) item.pull_request = { url: 'https://api.github.com/repos/o/r/pulls/' + n };
  return item;
}
function ghPage(start, count, prCount) {
  const items = [];
  for (let i = 0; i < count; i++) items.push(ghItem(start + i, i < prCount));
  return items;
}
function okRes(payload) {
  return { status: 200, ok: true, headers: { get: () => null }, json: async () => payload };
}
function errRes(status) {
  return { status, ok: false, headers: { get: h => (h === 'x-ratelimit-reset' ? '1890000000' : null) }, json: async () => ({}) };
}
// Serves the meta request, then the given pages by their ?page= number.
// opts.failPage/failStatus make one page answer with an error status instead.
function stubFetch(pages, opts) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    if (!url.includes('/issues?')) {
      return okRes({ full_name: 'o/r', open_issues_count: 999, description: '', html_url: 'https://github.com/o/r' });
    }
    const page = Number(new URL(url).searchParams.get('page'));
    if (opts && opts.failPage === page) return errRes(opts.failStatus || 403);
    return okRes(pages[page] || []);
  };
  fn.issueCalls = () => calls.filter(u => u.includes('/issues?'));
  return fn;
}
async function withFetch(stub, fn) {
  const real = global.fetch;
  global.fetch = stub;
  try { return await fn(); } finally { global.fetch = real; }
}

let dpassed = 0;
async function acheck(name, fn) {
  try { await fn(); dpassed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; }
}

async function dataTests() {
  console.log('fetchRepoIssues — paging past pull requests (synthetic fixture)');

  await acheck('pages of pure pull requests do not starve the board (the vuejs/core case)', async () => {
    // Pages 1–2 are 100% pull requests; the real issues start on page 3.
    const stub = stubFetch({
      1: ghPage(1, 100, 100),
      2: ghPage(101, 100, 100),
      3: ghPage(201, 100, 70),   // 30 real issues among 70 PRs
      4: ghPage(301, 20, 10)     // short page: 10 more issues, then the endpoint ends
    });
    const out = await withFetch(stub, () => TriageData.fetchRepoIssues('o', 'r'));
    assert.strictEqual(out.issues.length, 40);
    assert.ok(out.issues.every(i => !String(i.title).startsWith('Pull request')), 'a PR leaked into the board');
    assert.strictEqual(out.partial, false);
    assert.strictEqual(stub.issueCalls().length, 4);
    assert.ok(stub.issueCalls()[0].includes('sort=updated&direction=asc'), 'sort order changed: ' + stub.issueCalls()[0]);
  });

  await acheck('stops at exactly 200 real issues and asks for no more pages', async () => {
    const stub = stubFetch({
      1: ghPage(1, 100, 40),     // 60 issues
      2: ghPage(101, 100, 40),   // 60 more (120)
      3: ghPage(201, 100, 0),    // plenty more — only 80 of them are taken
      4: ghPage(301, 100, 0)
    });
    const out = await withFetch(stub, () => TriageData.fetchRepoIssues('o', 'r'));
    assert.strictEqual(out.issues.length, 200);
    assert.strictEqual(stub.issueCalls().length, 3);
  });

  await acheck('hitting the page cap with issues still unfetched is flagged partial, never silent', async () => {
    const pages = {};
    for (let p = 1; p <= TriageData.MAX_PAGES; p++) pages[p] = ghPage((p - 1) * 100 + 1, 100, 97); // 3 issues a page
    pages[TriageData.MAX_PAGES + 1] = ghPage(TriageData.MAX_PAGES * 100 + 1, 100, 0); // must never be read
    const stub = stubFetch(pages);
    const out = await withFetch(stub, () => TriageData.fetchRepoIssues('o', 'r'));
    assert.strictEqual(out.issues.length, 3 * TriageData.MAX_PAGES);
    assert.strictEqual(out.partial, true);
    assert.strictEqual(stub.issueCalls().length, TriageData.MAX_PAGES);
  });

  await acheck('a rate limit mid-paging surfaces as the plain ratelimit error, not a partial board', async () => {
    const stub = stubFetch({ 1: ghPage(1, 100, 50) }, { failPage: 2, failStatus: 403 });
    let caught = null;
    try { await withFetch(stub, () => TriageData.fetchRepoIssues('o', 'r')); }
    catch (e) { caught = e; }
    assert.ok(caught, 'expected the fetch to throw');
    assert.strictEqual(caught.kind, 'ratelimit');
    assert.ok(caught.message.includes('free limit'), 'error lost its plain words: ' + caught.message);
  });

  await acheck('a short first page ends paging (endpoint exhausted, not partial)', async () => {
    const stub = stubFetch({ 1: ghPage(1, 12, 7) }); // 5 issues, page not full
    const out = await withFetch(stub, () => TriageData.fetchRepoIssues('o', 'r'));
    assert.strictEqual(out.issues.length, 5);
    assert.strictEqual(out.partial, false);
    assert.strictEqual(stub.issueCalls().length, 1);
  });

  console.log('\n' + dpassed + ' data checks passed' + (process.exitCode ? ' — WITH FAILURES' : ''));
}
dataTests();
