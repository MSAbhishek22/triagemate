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
