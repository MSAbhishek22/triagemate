# TriageMate — interaction inventory (23 Nov 2026)

Every visible control, what it does, and how it was verified. Browser QA: `qa/run_qa.py` — **24/24 checks passed**, no app console/page errors. Screenshots: `qa/shot-hero.png`, `qa/shot-desk.png`, `qa/shot-plan.png` (visually inspected).

| # | Control | Behaviour | Verified |
|---|---------|-----------|----------|
| 1 | Header "Motion: full/low" toggle | Toggles `low-motion` on the page: kills the hero tilt, the stamp animation and smooth scrolling; button label + `aria-pressed` update | QA checks 4–5 |
| 2 | Hero "Open the desk" button | Anchor-scrolls to the app section | Present in page; native anchor |
| 3 | Repo input + "Run triage" | Parses owner/repo or a pasted GitHub link; fetches the repo + up to 200 least-recently-updated open issues from the live GitHub API; renders summary, board and plan. Bad input gets a plain error, not silence | QA: bad-input check; live run lands in a handled state (see note) |
| 4 | Quick-pick chips (tailwindlabs/tailwindcss, vuejs/core, sindresorhus/awesome) | Fill the input and run immediately | Same code path as #3 |
| 5 | "Load the captured sample instead" | Loads `tests/fixture-issues.json` — real issues captured from tailwindlabs/tailwindcss on 23 Nov 2026 — and runs the full pipeline offline; the status line and summary tag both say it is a captured sample, not live data | QA checks 6–9 |
| 6 | Filter chips (Everything / Bugs / Missing basics / Likely duplicates / Stale / Unlabelled) | Re-render the board with only matching cards; counts verified against the core (14 bugs, 4 missing-basics, 16 all on the sample) | QA checks 10–12 |
| 7 | Issue card title link | Opens the real issue on GitHub in a new tab | Rendered from the API's own `html_url` |
| 8 | Plan tick boxes | Tick/untick an action; the counter updates; a green "queued" stamp lands on ticked rows; ticks persist per repo in localStorage | QA checks 14–16 |
| 9 | "Copy reply" (on reply actions) | Copies the drafted reply text to the clipboard; button confirms with "Copied" | QA check 13 (presence); same copy helper as #11 |
| 10 | "Tick all" / "Clear ticks" | Ticks or clears every plan action; counter follows | QA checks 17–18 |
| 11 | "Copy plan" | Copies the markdown plan containing ONLY ticked actions | Same generator verified in #12 + Node tests |
| 12 | "Download plan (.md)" | Downloads `triage-plan-<owner>-<repo>.md`; content checked: starts with the plan title, contains the ticked action, excludes unticked ones | QA checks 19–21 |
| 13 | Hero card stack | Tilts ≤6° toward the pointer (transform only); stills under the motion toggle, on touch, and under `prefers-reduced-motion` | Screenshot + toggle checks |
| 14 | Footer link to Homingo Hack Days | Opens the organiser's site | Real external link |

## The one environment note
This build VM's Chromium cannot tunnel out to api.github.com (the browser logs `ERR_TUNNEL_CONNECTION_FAILED`), so the live run inside the VM browser lands — correctly — in the app's plain "Could not reach GitHub" error state. The live path itself is verified from this same machine by curl (real API responses captured 23 Nov 2026, including the test fixture) and by the API's `Access-Control-Allow-Origin: *` header, which is what a judge's browser needs. Final live verification happens again on the public deployment (parent step).

## Fix note — 23 Nov 2026 (later the same day)

Live verification on the public deployment found a real defect: a run on vuejs/core came back with an empty board although the repo has hundreds of open issues. Cause: `js/data.js` fetched at most 2 pages (200 items) from the issues endpoint and filtered pull requests out only afterwards; on vuejs/core the 200 least-recently-updated items are all pull requests (299 open PRs sit ahead of its oldest open issue), so nothing survived the filter and the board read as "0 open issues".

Fix: the fetch now keeps paging until 200 **real** issues are collected, the endpoint's pages run out, or a scan cap of 10 pages (1,000 items) is reached. If the cap is what stops the walk, the result carries a `partial` flag and the status line says so in plain words ("only part of the pile… some open issues are not shown"). A rate limit or any other fetch error mid-paging still throws the existing plain-words error — no partial board is ever presented as complete. Sort order (least-recently-updated first) and everything downstream are unchanged; row 3's behaviour above now reads "up to 200 real issues, paging past pull requests".

Coverage: 5 new Node data checks in `tests/core.test.js` drive `fetchRepoIssues` against synthetic paged payloads (hand-made, in the endpoint's shape). The vuejs/core reproduction — pages 1–2 pure pull requests, real issues from page 3 — failed before the fix (0 issues returned where 40 were owed) and passes after. Node suite now **29/29**; browser QA unchanged at **24/24** (the VM browser still cannot reach the live API — see the environment note above). Re-verification of this fix on the public deployment happens after the parent pushes.
