# Homingo Hack Days (Agents track) — ideation, 23 Nov 2026

Rules applied: the ABHI_22 blueprint (brief first, real data where the brief allows, one fitted build), the user's fleet patterns (matcher, research-with-receipts, rules triage — do not rebuild what already exists in the fleet), and the event's own test: *ship something that works, on a real problem, not slides.* Open theme, so the problem is ours to pick inside the Agents track.

The user already has: Verity (research with receipts), FormSaathi (forms agent), FlagAgent (feature-flag changes with a human approval step), SchemeSathi (scheme matcher). None of the concepts below repeats one of those.

## Concepts and scores (out of 5 each)

| # | Concept | Judge fit | Real-data honesty | Buildability | Demo strength | Total |
|---|---------|-----------|-------------------|--------------|---------------|-------|
| 1 | **TriageMate** — an agent that triages a public GitHub repo's open issues: classifies each one, spots bug reports missing the basics, links likely duplicates, ranks what to touch first, and drafts the replies — maintainer approves, plan exports as a checklist | 5 | 5 | 4 | 5 | **19** |
| 2 | WikiPrep — a study agent that reads a real Wikipedia article on any topic, builds a quiz from its actual sections, grades answers against the text, and reschedules weak spots | 4 | 5 | 5 | 4 | 18 |
| 3 | RepoWatch — a morning-brief agent for one GitHub repo: what changed since your last visit, which PRs sit unreviewed, which issues went stale | 4 | 5 | 4 | 3 | 16 |
| 4 | KalPlan — a weather agent: reads the real Open-Meteo forecast for a city and picks the best day and time windows for a match, a run, a shoot or a trip, with reasons | 3 | 5 | 5 | 3 | 16 |
| 5 | FrontPage — a news agent that scans Hacker News, scores stories against interests you set, and writes a short brief with links | 3 | 5 | 5 | 3 | 16 |

## Why TriageMate wins
- **Judge fit:** the Agents track page asks for "autonomous agents that plan, use tools and finish real tasks end to end". Issue triage is a real, weekly task for every open-source maintainer, and the agent does the whole pass — read, judge, draft, order — leaving only approval to the human.
- **Real data, checkable:** it works on the live GitHub API (public, no key). Every label it suggests shows the signal it came from, so a judge can open the same issue and check the agent's work. Nothing is mocked; the one offline sample is real issues captured from a public repo, labelled with their source and date.
- **Not a chatbot skin:** there is no chat box. The agent's work is a board, a set of reasons, and a plan.
- **Honest limits, stated up front:** read-only — it never asks for a GitHub token, so it cannot post or label directly; the approved plan exports as a markdown checklist the maintainer works through. Unauthenticated GitHub API allows 60 requests/hour per IP; the app fetches at most 2 pages and says so.

## The build
**TriageMate** — static web app (HTML/CSS/JS, no build step), one tested core (`js/core.js`: repo-input parsing, classification, missing-info checks, duplicate detection by title similarity, staleness, priority, plan building) used by the browser app; `js/data.js` talks to the GitHub API; tests pin the core to real issues captured from tailwindlabs/tailwindcss on 23 Nov 2026 (`tests/fixture-issues.json`, tests only — the app always fetches live, or loads that same captured set as a clearly labelled sample).

Design identity: "The Triage Desk" — see design/DESIGN_CONSTITUTION.md.
