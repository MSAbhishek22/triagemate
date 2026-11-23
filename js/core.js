/* TriageMate core — pure logic, no DOM, no network.
   The same file runs in the browser (window.TriageCore) and in Node tests.
   Every judgement the agent makes returns the signals behind it, so a
   maintainer can check the work against the real issue. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TriageCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY = 24 * 60 * 60 * 1000;

  /* ---------- repo input ---------- */

  // Accepts "owner/repo", "github.com/owner/repo", a full issue URL, etc.
  function parseRepoInput(raw) {
    if (!raw || typeof raw !== 'string') return null;
    let s = raw.trim();
    if (!s) return null;
    s = s.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
    if (s.toLowerCase().startsWith('github.com/')) s = s.slice('github.com/'.length);
    s = s.split(/[?#]/)[0].replace(/\/+$/, '');
    const parts = s.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0], repo = parts[1].replace(/\.git$/i, '');
    if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
    return { owner, repo, full: owner + '/' + repo };
  }

  /* ---------- text helpers ---------- */

  const STOPWORDS = new Set(('the a an and or of to in on for with is are was were be been it its this that when while after before not no yes ' +
    'i we you he she they my our your his her their me us him them do does did have has had can could should would will just').split(' '));

  function tokenize(text) {
    const out = new Set();
    String(text || '').toLowerCase().split(/[^a-z0-9.+#]+/).forEach(function (w) {
      w = w.replace(/^[.+#]+|[.+#]+$/g, '');
      if (w.length > 2 && !STOPWORDS.has(w)) out.add(w);
    });
    return out;
  }

  function jaccard(a, b) {
    if (!a.size || !b.size) return 0;
    let inter = 0;
    a.forEach(function (w) { if (b.has(w)) inter++; });
    return inter / (a.size + b.size - inter);
  }

  function labelNames(issue) {
    return (issue.labels || []).map(function (l) { return (typeof l === 'string' ? l : l.name || '').toLowerCase(); });
  }

  /* ---------- classification ---------- */

  const BUG_WORDS = ['error', 'cannot', "can't", 'cant', 'fails', 'failing', 'failed', 'failure', 'crash', 'crashes', 'crashed',
    'broken', 'not working', "doesn't work", 'does not work', 'bug', 'regression', 'exception', 'stack trace', 'hangs', 'hanging',
    'never ends', 'never end', 'infinite', 'leak', 'wrong output', 'incorrect', 'unexpected', 'problematic', 'conflicts', 'preventing'];
  const FEATURE_WORDS = ['feature request', 'add support', 'please add', 'support for', 'would be nice', 'suggestion', 'enhancement',
    'proposal', 'request:', 'add ability', 'allow users', 'option to'];
  const QUESTION_STARTS = ['how to', 'how do', 'how can', 'how does', 'is it possible', 'is there a way', 'can i', 'can you', 'what is the', 'why does', 'why is'];
  const DOC_WORDS = ['documentation', 'docs', 'typo', 'readme', 'document the', 'missing from the docs'];

  function includesAny(hay, needles) {
    const hits = [];
    for (const n of needles) if (hay.includes(n)) hits.push(n);
    return hits;
  }

  // Returns { type: 'bug'|'feature'|'question'|'docs'|'other', signals: [..] }.
  // Existing GitHub labels win first — they are the maintainer's own word.
  function classify(issue) {
    const labels = labelNames(issue);
    const title = String(issue.title || '');
    const body = String(issue.body || '');
    const text = (title + '\n' + body).toLowerCase();
    const signals = [];

    for (const l of labels) {
      if (/\bbug\b|defect/.test(l)) { signals.push('already labelled "' + l + '"'); return { type: 'bug', signals }; }
      if (/enhancement|feature/.test(l)) { signals.push('already labelled "' + l + '"'); return { type: 'feature', signals }; }
      if (/question/.test(l)) { signals.push('already labelled "' + l + '"'); return { type: 'question', signals }; }
      if (/documentation|docs/.test(l)) { signals.push('already labelled "' + l + '"'); return { type: 'docs', signals }; }
    }

    const t = title.toLowerCase().trim();
    for (const q of QUESTION_STARTS) {
      if (t.startsWith(q)) { signals.push('title starts with "' + q + '"'); return { type: 'question', signals }; }
    }
    if (/\?\s*$/.test(t) && !BUG_WORDS.some(function (w) { return t.includes(w); })) {
      signals.push('title is phrased as a question');
      return { type: 'question', signals };
    }

    const docHits = includesAny(text, DOC_WORDS);
    if (docHits.length && text.length < 900) { signals.push('mentions "' + docHits[0] + '"'); return { type: 'docs', signals }; }

    const featHits = includesAny(text, FEATURE_WORDS);
    const bugHits = includesAny(text, BUG_WORDS);
    if (featHits.length && !bugHits.length) { signals.push('asks for "' + featHits[0] + '"'); return { type: 'feature', signals }; }
    if (bugHits.length) {
      bugHits.slice(0, 2).forEach(function (h) { signals.push('says "' + h + '"'); });
      if (/\[v?\d+(\.\d+)?[^\]]*\]/.test(title)) signals.push('title names a version — reads like a regression report');
      return { type: 'bug', signals };
    }
    if (featHits.length) { signals.push('asks for "' + featHits[0] + '"'); return { type: 'feature', signals }; }

    signals.push('no clear signal in the title or text');
    return { type: 'other', signals };
  }

  /* ---------- missing basics in a bug report ---------- */

  const VERSION_RE = /\bv?\d+\.\d+(\.\d+)?([-.][a-z0-9]+)?\b/i;
  const ENV_WORDS = ['windows', 'macos', 'mac os', 'linux', 'ubuntu', 'debian', 'arch', 'node', 'browser', 'chrome', 'firefox',
    'safari', 'edge', 'android', 'ios', 'docker', 'wsl'];

  // Only meaningful for bugs. Returns the list of basics that are missing.
  function missingInfo(issue) {
    const body = String(issue.body || '');
    const lower = body.toLowerCase();
    const missing = [];
    const hasSteps = /steps to reproduce|reproduction steps|to reproduce|minimal reproduction|repro/.test(lower) ||
      /(^|\n)\s*1[.)]\s+\S/.test(body);
    if (!hasSteps) missing.push('steps to reproduce');
    if (!VERSION_RE.test(body) && !VERSION_RE.test(String(issue.title || ''))) missing.push('the version it happens on');
    if (!includesAny(lower, ENV_WORDS).length) missing.push('the system it runs on (OS / runtime)');
    if (body.trim().length < 40) missing.push('a fuller description — the report is very short');
    return missing;
  }

  function replyDraft(issue, missing) {
    const bits = missing.map(function (m) { return '- ' + m; }).join('\n');
    return 'Hi, thanks for reporting this. To pin it down, could you add:\n' + bits +
      '\nA small reproduction case helps most. Once these are in, it is much easier to find the cause.';
  }

  /* ---------- duplicates ---------- */

  // For each issue, the single most similar other open issue, if it clears the bar.
  function findDuplicates(issues, threshold) {
    const bar = typeof threshold === 'number' ? threshold : 0.45;
    const tokens = issues.map(function (i) { return tokenize(i.title); });
    const out = new Map();
    issues.forEach(function (issue, idx) {
      let best = null;
      issues.forEach(function (other, jdx) {
        if (jdx === idx) return;
        const score = jaccard(tokens[idx], tokens[jdx]);
        if (score >= bar && (!best || score > best.score)) best = { number: other.number, title: other.title, score };
      });
      if (best) out.set(issue.number, best);
    });
    return out;
  }

  /* ---------- staleness ---------- */

  function daysSince(iso, now) {
    const t = new Date(iso).getTime();
    if (isNaN(t)) return 0;
    return Math.max(0, Math.floor((now - t) / DAY));
  }

  function staleness(issue, now) {
    const d = daysSince(issue.updated_at, now);
    if (d < 30) return { band: 'fresh', days: d };
    if (d < 90) return { band: 'quiet', days: d };
    if (d < 365) return { band: 'stale', days: d };
    return { band: 'ancient', days: d };
  }

  /* ---------- priority ---------- */

  // A transparent score: every point names its reason.
  function priority(issue, ctx, now) {
    let score = 0;
    const reasons = [];
    const stale = staleness(issue, now);
    if (stale.band === 'ancient') { score += 30; reasons.push('untouched for ' + stale.days + ' days'); }
    else if (stale.band === 'stale') { score += 20; reasons.push('untouched for ' + stale.days + ' days'); }
    else if (stale.band === 'quiet') { score += 8; reasons.push('quiet for ' + stale.days + ' days'); }
    const ageDays = daysSince(issue.created_at, now);
    if ((issue.comments || 0) === 0 && ageDays > 30) { score += 15; reasons.push('nobody has replied in ' + ageDays + ' days'); }
    if ((issue.comments || 0) >= 10) { score += 12; reasons.push((issue.comments) + ' comments — people are waiting on this'); }
    else if ((issue.comments || 0) >= 4) { score += 6; reasons.push((issue.comments) + ' comments'); }
    if (ctx && ctx.type === 'bug') { score += 10; reasons.push('it is a bug, not a request'); }
    if (ctx && ctx.missing && ctx.missing.length) { score += 8; reasons.push('the report is missing basics — one reply unblocks it'); }
    if (ctx && ctx.duplicateOf) { score += 5; reasons.push('likely a duplicate — cheap to close the loop'); }
    return { score, reasons };
  }

  /* ---------- the plan ---------- */

  const TYPE_LABEL = { bug: 'bug', feature: 'enhancement', question: 'question', docs: 'documentation', other: null };

  // One analysis pass over the fetched issues. Returns everything the UI shows.
  function analyse(issues, now) {
    const dups = findDuplicates(issues);
    const rows = issues.map(function (issue) {
      const cls = classify(issue);
      const missing = cls.type === 'bug' ? missingInfo(issue) : [];
      const stale = staleness(issue, now);
      const dup = dups.get(issue.number) || null;
      const pri = priority(issue, { type: cls.type, missing, duplicateOf: dup }, now);
      return { issue, type: cls.type, signals: cls.signals, missing, stale, duplicate: dup, priority: pri };
    });
    rows.sort(function (a, b) { return b.priority.score - a.priority.score; });
    return rows;
  }

  // Suggested actions, in the order a maintainer would work through them.
  function buildPlan(rows, now) {
    const at = typeof now === 'number' ? now : Date.now();
    const actions = [];
    rows.forEach(function (row) {
      const n = row.issue.number;
      const labels = labelNames(row.issue);
      const want = TYPE_LABEL[row.type];
      if (want && !labels.includes(want)) {
        actions.push({ id: 'label-' + n, issue: n, kind: 'label', text: 'Add the "' + want + '" label to #' + n, detail: 'Agent read: ' + row.signals.join('; ') });
      }
      if (row.type === 'bug' && row.missing.length) {
        actions.push({ id: 'reply-' + n, issue: n, kind: 'reply', text: 'Reply to #' + n + ' asking for the missing basics', detail: 'Missing: ' + row.missing.join(', '), reply: replyDraft(row.issue, row.missing) });
      }
      if (row.duplicate) {
        actions.push({ id: 'dup-' + n, issue: n, kind: 'link', text: 'Link #' + n + ' as a possible duplicate of #' + row.duplicate.number, detail: 'Titles are ' + Math.round(row.duplicate.score * 100) + '% alike in wording' });
      }
      if (row.stale.band === 'ancient' || row.stale.band === 'stale') {
        actions.push({ id: 'stale-' + n, issue: n, kind: 'review', text: 'Decide on #' + n + ' — close it, or say plainly what is blocking it', detail: 'Last activity ' + row.stale.days + ' days ago, ' + (row.issue.comments || 0) + ' comments so far' });
      }
      if (row.type === 'question' && (row.issue.comments || 0) === 0) {
        actions.push({ id: 'answer-' + n, issue: n, kind: 'reply', text: 'Answer the question in #' + n + ', or point to the doc that covers it', detail: 'Unanswered for ' + daysSince(row.issue.created_at, at) + ' days' });
      }
    });
    return actions;
  }

  function summarize(rows) {
    const byType = { bug: 0, feature: 0, question: 0, docs: 0, other: 0 };
    let unlabelled = 0, missingBasics = 0, dupCount = 0, staleCount = 0;
    rows.forEach(function (row) {
      byType[row.type]++;
      if (labelNames(row.issue).length === 0) unlabelled++;
      if (row.missing.length) missingBasics++;
      if (row.duplicate) dupCount++;
      if (row.stale.band === 'stale' || row.stale.band === 'ancient') staleCount++;
    });
    return { total: rows.length, byType, unlabelled, missingBasics, duplicates: dupCount, stale: staleCount };
  }

  function planToMarkdown(repoFull, rows, actions, chosenIds) {
    const chosen = actions.filter(function (a) { return chosenIds.has(a.id); });
    const lines = [];
    lines.push('# Triage plan — ' + repoFull);
    lines.push('');
    lines.push('Made by TriageMate from the live open issues. Work through it in GitHub; tick items off as you go.');
    lines.push('');
    chosen.forEach(function (a) {
      lines.push('- [ ] ' + a.text);
      if (a.detail) lines.push('  - ' + a.detail);
      if (a.reply) { lines.push('  - Suggested reply:'); a.reply.split('\n').forEach(function (l) { lines.push('    > ' + l); }); }
    });
    if (!chosen.length) lines.push('(No actions were ticked.)');
    lines.push('');
    return lines.join('\n');
  }

  return {
    parseRepoInput, tokenize, jaccard, labelNames, classify, missingInfo, replyDraft,
    findDuplicates, daysSince, staleness, priority, analyse, buildPlan, summarize, planToMarkdown
  };
});
