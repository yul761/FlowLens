# What Web Tracking Looks Like in Practice: A Reproducible HAR-Based Study

Most tracking conversations online are emotional, binary, and hard to verify.

So we built **FlowLens-Web** to answer a simpler question:

> If we run the same browsing flows repeatedly, what can we *actually observe* at the network layer?

This is not a blocker. Not an exploit tool. Not a deanonymization project.
It is a reproducible measurement workflow based on browser automation + HAR traces.

## Why We Built This
When people say “this site tracks users,” they often mix very different claims:
- This site calls third-party domains.
- This site sends identifier-like fields.
- The same identifiers repeat and persist across requests/runs.
- Therefore, ad personalization must be happening.

Only some of those are directly observable from network data.
FlowLens-Web separates them into explicit evidence levels.

## The Setup
We ran a full batch with:
- **10 websites**
- **3 scenarios** per site: `baseline`, `engaged`, `ad-click`
- **Target 3 runs** per scenario

Scenarios are important because behavior changes data flow.
Landing on a homepage is not the same as searching, clicking, and staying.

## Evidence Levels (What We Mean by “Signal Strength”)
We use a 5-level evidence ladder:
- **Level 1:** third-party domain observed
- **Level 2:** identifier-like field observed
- **Level 3:** same hash repeats in a run
- **Level 4:** same hash appears across domains
- **Level 5:** same hash persists across runs

Higher level means stronger *network-observed linkage capability*.
It still does **not** automatically prove internal ad decision logic.

## What We Found in This Batch
### 1) Coverage was high, but not perfect
- 9/10 sites produced complete scenario outputs.
- Amazon repeatedly hit timeout/session-close constraints in this environment.
- We kept failures as explicit results instead of hiding them.

### 2) Signal intensity is not uniform
Some social/media/platform cases showed much stronger identifier/reuse patterns.
Some content-heavy cases stayed relatively low in multiple scenarios.

### 3) User interaction stage matters
In A/B and funnel analyses, deeper interaction steps (especially click/dwell) often increased observable risk/signal metrics.

## What This Supports (and What It Doesn’t)
### You can reasonably say
- Tracking-related network signals vary significantly by site and scenario.
- Behavior transitions can change observable data-flow intensity.
- Reproducible runs can reveal stable vs unstable patterns.

### You should not claim from this alone
- “Platform X definitely did person-level ad targeting on this user.”
- “These hashes prove real-world identity.”
- “This behavior is universal across all regions/devices/logged-in states.”

## Method Transparency
- Data source: browser-side HAR traces only.
- Identifier handling: raw values are never published; only redacted snippets + hashes.
- Scope boundary: this is network evidence, not backend ad-decision telemetry.

## Why This Matters
There is a gap between anecdotes (“everything tracks you”) and reverse engineering internals (expensive, brittle, often inaccessible).

FlowLens-Web sits in the middle:
- practical enough to run repeatedly,
- explicit enough to communicate uncertainty,
- structured enough for comparisons over time.

## How to Reproduce (Minimal)
```bash
npm i
npx playwright install chromium
npm run flowlens -- study-matrix --sites <site-list> --scenarios baseline,engaged,ad-click --runs 3
```

## Data and Full Write-up
- Repository: https://github.com/yul761/FlowLens
- Full-batch summary: `data/reports/published/formal-v1-full-overall-summary.md`
- Academic-style article: `data/reports/published/public-v1-academic-article.md`

## What’s Next
We are extending this to:
1. stronger A/B single-variable controls (consent/login/click-id)
2. longer temporal windows (multi-day persistence curves)
3. cross-environment robustness (device/profile/region)

If you care about tracking transparency, the key is not louder claims.
It is better evidence design.
