# TriageMate — an issue triage agent for open-source maintainers

TriageMate reads a public GitHub repository's open issues, works out which are bugs, which reports are missing the basics, and which two are the same problem said twice — then ranks the pile and drafts the replies. The maintainer approves the plan. Nothing is posted in anyone's name.

Built for **Homingo Hack Days, Edition 01** (open theme: AI for real problems) — **Agents track**. Event: https://hackathon.homingo.co.in/

## Submission Information
- **Live site:** https://msabhishek22.github.io/triagemate/ — the whole product. No key, no sign-in, read-only.
- **Event:** Homingo Hack Days, Edition 01 — Agents track, entered solo. Submission window 4–6 Dec 2026 (deadline 6 Dec, 11:59 PM IST), filed from the Homingo dashboard.
- **Demo video:** recorded from the live deployment — a live vuejs/core run: 200 issues read, the plan ticked, the checklist downloaded (recording notes in `demo-video/`). The public link is added here when the filing is made in the 4–6 Dec window.
- **Results, counted** (1 Dec 2026, on this build — each figure from running the shipped code on the shipped data): Node suite **29/29** (24 core checks + 5 data-paging checks) · browser QA **24/24** · one pass over the 16 real captured sample issues → **33 plan actions** (14 labels to add, 4 replies drafted, 15 reviews), exported as an 87-line markdown checklist. The same run is walked, with screenshots, on the live page under "One pile, walked".
- **Honest limits, in short:** read-only by design — it never posts, labels or closes · it reads words, not intent, and "needs a look" is a designed answer · GitHub's free limit caps a pass at 200 open issues · the offline sample is real captured issues, labelled with source and date wherever it appears. The full list is at the end of this README.

## The problem, in one breath
Every open-source project has the same pile: bug reports with no steps to reproduce them, the same fault filed twice in different words, questions nobody answered, good reports untouched for a year. The maintainer's first hour goes on sorting, not fixing. TriageMate does the sorting pass and shows its work.

## What it does
- **Read** — fetches open issues from the public GitHub API, least-recently-touched first (the neglected end), up to 200 real issues. The endpoint mixes pull requests into that list, so a pass keeps paging past them — up to 10 pages (1,000 items) scanned to find the 200. If the scan cap stops it first, the page says the pile is only partly read.
- **Classify** — each issue is read as a bug, feature request, question, docs matter, or honestly "needs a look". The exact words and labels behind the read are printed on the card, so anyone can check it against the real issue.
- **Check** — bug reports are checked for the basics: steps to reproduce, the version, the system. Missing pieces are listed, and a short reply asking for exactly those pieces is drafted.
- **Link** — issue titles are compared pairwise; near-identical wording is flagged as a likely duplicate, with the match strength shown.
- **Rank** — a priority score per issue, and every point in it is a plain reason: how long it has waited, how many people are in the thread, whether one reply unblocks it.
- **Hand over** — the plan is a tick list. Ticked actions export as a markdown checklist to work through in GitHub.

## Run it
It is a static site — no build step, no key, no sign-in.

```bash
# any static server, e.g.
python3 -m http.server 5173
# open http://localhost:5173
```

Type any public repo as `owner/repo` (or paste a GitHub link) and press **Run triage**. If GitHub's free rate limit is used up, the page says so and offers a captured sample instead — real issues taken from `tailwindlabs/tailwindcss` on 23 Nov 2026, labelled as a sample wherever it appears.

## How it is built
- `js/core.js` — the whole agent brain as pure functions: repo-input parsing, classification, missing-basics checks, duplicate detection (Jaccard similarity on title words), staleness, priority scoring, plan building, markdown export. It runs in the browser and in the Node tests unchanged.
- `js/data.js` — the GitHub API layer (repo + issues; pages through the endpoint skipping pull requests until 200 real issues are read, the endpoint runs out of pages, or the 10-page scan cap is hit; 404 / rate-limit / network errors turned into plain sentences) and the sample loader.
- `js/app.js` — the page: summary strip, filterable board, tickable plan, clipboard + download export, per-repo tick persistence in localStorage.
- `index.html` + `css/styles.css` — the landing (problem → the fix → the desk → what a pass gives you → honest limits) in the "Triage Desk" identity: paper, ink, a red pencil. The reasoning is in `design/DESIGN_CONSTITUTION.md`.

## Tests
```bash
node tests/core.test.js   # 29 checks, no dependencies
python3 qa/run_qa.py      # browser QA in Chromium — 24 checks (needs playwright)
```
The Node tests pin the core to **real issues** captured from the GitHub API (`tests/fixture-issues.json` — tailwindlabs/tailwindcss, captured 23 Nov 2026; a test fixture and the app's offline sample only — the app itself fetches live). A few small hand-made cases test single rules and are marked as such in the test file. Five more Node checks drive the fetch itself against hand-made paged payloads in the endpoint's shape — pages of pure pull requests before the real issues, the 200-issue stop, the scan cap, a rate limit arriving mid-paging — because the starved-board bug they pin lived in the paging, not the core. The browser QA drives the real page: sample flow, filters, plan ticks, the markdown download, bad input, and error handling.

## What existed before 21 Nov 2026
Nothing of TriageMate. It was designed and built inside the Homingo build window (21 Nov – 6 Dec 2026). The only outside pieces are the public GitHub API and system font stacks. No libraries, no frameworks.

## AI tools used (as the event asks)
The code was written with an AI coding assistant (Claude, by Anthropic) under the author's direction, and reviewed and tested by the author. The app itself uses **no AI model at runtime** — its judgements are plain rules whose signals are printed on every card, so a maintainer can check each one. That is a deliberate choice: triage a maintainer cannot audit is triage they cannot trust.

## Limits, plainly
- **Read-only by design.** TriageMate never asks for a GitHub token, so it cannot post, label or close anything. The approved plan is a checklist you carry out yourself.
- **It reads words, not minds.** Classification works from titles, text and labels. When the signal is weak it says "needs a look" rather than guessing.
- **GitHub's free limit applies:** 60 API requests an hour per connection with no key. A pass reads at most 200 open issues and says so on the page. Finding them can take up to 10 page requests on a pull-request-heavy repo; if the scan stops at that cap, the status line says the pile is only partly read rather than letting a short board pass as the whole story.
