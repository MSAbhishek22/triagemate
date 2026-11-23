/* TriageMate data layer — talks to the public GitHub API (no key, read-only)
   and loads the labelled offline sample. Browser only. */
(function (root) {
  'use strict';

  const API = 'https://api.github.com';
  const MAX_ISSUES = 200;     // a pass reads at most 200 real open issues
  const MAX_PAGES = 10;       // scan cap: at most 10 pages (1,000 endpoint items) are
                              // scanned while looking for those 200 — the issues
                              // endpoint mixes in pull requests, so the pages a
                              // pass must walk past vary from repo to repo
  const PER_PAGE = 100;

  function ghError(kind, message, extra) {
    const e = new Error(message);
    e.kind = kind;
    if (extra) Object.assign(e, extra);
    return e;
  }

  async function fetchJson(url) {
    let res;
    try {
      res = await fetch(url, { headers: { 'Accept': 'application/vnd.github+json' } });
    } catch (err) {
      throw ghError('network', 'Could not reach GitHub. Check the connection and try again.');
    }
    if (res.status === 404) throw ghError('notfound', 'That repository was not found. Check the owner and name.');
    if (res.status === 403 || res.status === 429) {
      const reset = res.headers.get('x-ratelimit-reset');
      const when = reset ? new Date(Number(reset) * 1000) : null;
      throw ghError('ratelimit',
        'GitHub\'s free limit for this connection is used up (60 requests an hour, no key).' +
        (when ? ' It resets around ' + when.toLocaleTimeString() + '.' : '') +
        ' The captured sample below still works.',
        { resetAt: when });
    }
    if (!res.ok) throw ghError('http', 'GitHub answered with an error (' + res.status + '). Try again in a bit.');
    return res.json();
  }

  // Fetches the repo and its least-recently-updated open issues (the neglected end
  // first). Keeps paging until MAX_ISSUES real issues are collected — pull requests
  // are skipped as they are met, however many pages that takes — until the endpoint
  // runs out of pages, or until the MAX_PAGES scan cap. A fetch error mid-paging
  // (rate limit included) throws, as before: no partial board is ever returned
  // dressed as a complete one. If the scan cap is what stopped the walk, the
  // result is flagged `partial` so the page can say so in plain words.
  async function fetchRepoIssues(owner, repo, onProgress) {
    const meta = await fetchJson(API + '/repos/' + owner + '/' + repo);
    const issues = [];
    let partial = false;
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (onProgress) onProgress(page);
      const batch = await fetchJson(API + '/repos/' + owner + '/' + repo +
        '/issues?state=open&sort=updated&direction=asc&per_page=' + PER_PAGE + '&page=' + page);
      for (const item of batch) {
        if (item.pull_request) continue; // the issues endpoint mixes in pull requests
        if (issues.length >= MAX_ISSUES) break;
        issues.push({
          number: item.number, title: item.title, body: item.body || '',
          labels: (item.labels || []).map(l => ({ name: l.name })),
          created_at: item.created_at, updated_at: item.updated_at,
          comments: item.comments, user: { login: item.user ? item.user.login : 'unknown' },
          state: item.state, html_url: item.html_url
        });
      }
      if (issues.length >= MAX_ISSUES) break; // the 200 this pass reads are in
      if (batch.length < PER_PAGE) break;     // the endpoint has no more pages
      if (page === MAX_PAGES) partial = true; // the scan cap stopped the walk,
                                              // with a full page just read — more
                                              // open issues may sit beyond it
    }
    return {
      repo: { full: meta.full_name, openIssues: meta.open_issues_count, description: meta.description || '', url: meta.html_url },
      issues, fetchedAt: new Date(), partial
    };
  }

  // The offline sample: real issues captured from the GitHub API, labelled as such.
  async function loadSample() {
    const res = await fetch('tests/fixture-issues.json');
    if (!res.ok) throw ghError('http', 'The sample file could not be loaded.');
    const data = await res.json();
    return {
      repo: { full: 'tailwindlabs/tailwindcss', openIssues: data.issues.length, description: 'Captured sample — not a live count.', url: 'https://github.com/tailwindlabs/tailwindcss' },
      issues: data.issues, fetchedAt: new Date(), sample: true, sampleSource: data.source, sampleDate: data.captured
    };
  }

  root.TriageData = { fetchRepoIssues, loadSample, MAX_ISSUES, MAX_PAGES, PER_PAGE };
})(typeof self !== 'undefined' ? self : this);
