# AGENTS.md — TriageMate (Homingo Hack Days, Edition 01)

Read this first, then `VERIFICATION.md`, `IDEATION.md` and `design/DESIGN_CONSTITUTION.md`.

## Governing rules
- ABHI_22 Unified Master Blueprint v2.0 (~/workspace/abhi_22/ABHI_22_UNIFIED_MASTER_BLUEPRINT.md) governs: truth over claims, no fabrication, release gates in Part V.
- The event's own rules outrank everything else: build inside the window (21 Nov – 6 Dec 2026), submit a public repo + short demo video from the Homingo dashboard between 4–6 Dec 2026 (deadline 6 Dec 11:59 PM IST), list AI tools used in the README.
- Human-tone rule: plain words, short sentences, no marketing/AI hype words, in the site copy, README and submission text.

## Hard project rules
- The app works on REAL GitHub data (public API, no key). No mock issues anywhere in the product. The one offline sample is real issues captured from tailwindlabs/tailwindcss on 23 Nov 2026 (`tests/fixture-issues.json`) and is labelled with source and date wherever it appears.
- Read-only by design: never ask for a GitHub token, never post, label or close anything. The approved plan exports as a markdown checklist.
- Every classification shows its signals. A label the maintainer cannot check is a bug, not a feature.
- Every visible control must work or be removed. Keep `qa/INTERACTION_INVENTORY.md` current.
- Never edit a test to make it pass. Fix the code or report the failure.
- State lives in the submission ledger and this folder's notes — update both when something changes state.

## State of the build
- 23 Nov 2026: event verified (VERIFICATION.md), concept picked (IDEATION.md), build complete locally — Node tests 29/29 (24 core + 5 data-paging checks added 23 Nov for the PR-starvation fix), browser QA 24/24, committed. Remaining: repo creation in the user's browser → push → Pages → live verification → demo video from live → file from the Homingo dashboard in the 4–6 Dec window. See PLAN.md.
