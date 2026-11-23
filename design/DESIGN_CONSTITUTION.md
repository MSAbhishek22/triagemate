# TriageMate — Design Constitution

Written before the frontend, per the ABHI_22 blueprint (≥5 real references researched first; a distinct visual identity per project; no dead controls; problem → solution → app → outcome).

## References researched (user's standing set — patterns only, nothing copied)
- **minimal.gallery** — Swiss restraint: one strong type size step, lots of air, nothing decorative that does not carry meaning. Taken: the type discipline and the confidence to leave space empty.
- **land-book.com** — how landing pages sequence a story: one idea per screen, the product shown early, not teased. Taken: hero shows the actual board within the first screen.
- **onepagelove.com** — single-page rhythm and section labelling with small caps kickers. Taken: numbered section kickers ("01 — The problem").
- **dark.design** — proof that a dark UI is not the only serious look; several featured works use paper-light editorial layouts with one hot accent. Taken: permission to go light in a fleet of dark UIs.
- **21st.dev** — component-level polish: consistent radius, one shadow language, states that are visibly different (hover vs selected vs disabled). Taken: the state discipline for chips, cards and tick boxes.
- **Skiper UI** — small physical-feeling motions: cards that settle, stamps that land. Taken: the "QUEUED" stamp on approved plan actions, transform/opacity only.

## The identity: "The Triage Desk"
A maintainer's desk, not a dashboard. Paper, ink, and a red pencil.

- **Ground:** warm paper `#faf7f1`; panels in plain white with a 1px ink border.
- **Ink:** `#1d1a16` for text; soft ink `#5c554b` for secondary text.
- **Red pencil:** `#c03527` — used the way a person circles things by hand: type tags for bugs, the underline on the active filter, the stamp.
- **Stamp green:** `#1e7a46` — only for "queued/done" states.
- **Amber:** `#a86a12` — only for "stale / needs info" warnings.
- This is deliberately the fleet's first light, editorial UI — Verity is dark glass and serif, GeoRaksha is radar green, FlagAgent is slate and phosphor, PolyGlance is a green terminal, Delhi Bus Bheed is a departure board. TriageMate must not read as any of them in a different colour; the paper-and-ink desk is a different object, not a re-skin.

## Type and shape rules
- Display: Georgia, "Times New Roman", serif — editorial headlines, tight leading.
- Body/UI: system sans (`-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial`).
- Data (issue numbers, counts, dates): ui-monospace / "SF Mono" / Consolas.
- Fixed type scale, nothing else: 12 / 13 / 14 / 16 / 20 / 28 / 40 px. Nothing under 12px anywhere.
- Radius scale: 4px (tags, inputs), 8px (cards), 999px (chips). No other radii.
- Borders do the work shadows usually do: 1px ink at 14% for hairlines, 1px solid ink for cards on the desk.

## The one spatial moment
The hero carries a small stack of three index cards — real issue titles from a public repo — fanned with slight rotation and depth. The stack tilts a few degrees toward the pointer (transform only, ≤5°, off for touch and for reduced motion). It is the product in miniature: a pile of untriaged issues becoming a sorted desk. Everywhere else, motion is a 120–180ms ease on transform/opacity; a Low motion toggle in the header and `prefers-reduced-motion` both still the tilt and the stamp.

## Landing structure (fixed order)
1. Hero — what it is, one line; the card stack; the repo input is *in the app section*, the hero button scrolls to it.
2. **01 — The problem** — open issues pile up; maintainers lose hours to sorting before fixing.
3. **02 — The fix** — what the agent does, in the order it does it (read → classify → check → link → rank → draft).
4. **03 — The desk** — the app itself.
5. **04 — What a pass gives you** — the outcome, in words; the live numbers live in the app's own summary strip, computed from the run, never hard-coded.
6. Honest limits + footer — read-only by design, rate limit, sample labelled.

## Hard rules carried into the build
- Every visible control works or is removed. The control list lives in qa/INTERACTION_INVENTORY.md.
- Animate transform + opacity only; pause nothing because nothing loops; reduced-motion respected.
- No invented numbers anywhere on the page. Counts come from the run itself.
