# TriageMate — plan and release state

**Event:** Homingo Hack Days, Edition 01 (Unstop + hackathon.homingo.co.in). **Track:** Agents. **Pass:** HK26-27GBGM (solo).
**Submission window:** 4–6 Dec 2026, deadline **6 Dec 2026, 11:59 PM IST**, filed from the Homingo dashboard.
**Submission needs:** public GitHub repo with README + setup steps; short demo video link (required); live link optional; deck optional.

## Done (23 Nov 2026)
- [x] Event verified from official sources → VERIFICATION.md (free, solo OK, India, Agents track, open theme, bring-your-own-problem allowed)
- [x] Ideation with scorecard → IDEATION.md (TriageMate, 19/20)
- [x] Design constitution before the frontend → design/DESIGN_CONSTITUTION.md ("The Triage Desk")
- [x] Build: landing (problem → fix → desk → outcome → limits) + the app (live GitHub API, tested core, plan + markdown export, labelled captured sample)
- [x] Node tests 24/24 (core pinned to real captured issues)
- [x] Browser QA 24/24, 0 app errors; screenshots inspected (one real spacing issue found and fixed in CSS)
- [x] Local git commit

## Remaining (parent handles, in order)
- [ ] Create the empty public repo `triagemate` in the user's browser (github.com/new — the connector cannot create repos), then push this folder via the connector snapshot, README included
- [ ] Enable GitHub Pages (main / root) → live URL; verify as a signed-out stranger, including one LIVE run against a real repo (the VM browser cannot reach api.github.com — the live check must happen on the deployment)
- [ ] Record the demo video from the LIVE deployment (landing → run on a real repo → board reasons → tick plan → download the checklist), publish, and note the link here
- [ ] File from the Homingo dashboard in the 4–6 Dec window: repo link + video link (+ live link); deadline 6 Dec 2026, 11:59 PM IST
- [ ] Add the submission to the ledger once filed

## Blueprint status
INCOMPLETE by design at this step: build, tests and QA gates pass locally; the live-deployment, repo-match and video gates close only after the steps above.
