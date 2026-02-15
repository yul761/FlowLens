# flowlens-web

FlowLens-Web is a HAR-based web data-flow observatory for research.
It records browser network activity, extracts identifier-like signals, and ranks evidence confidence across single-run and multi-run experiments.

## What Is FlowLens

- Research-focused CLI for reproducible web measurement.
- Uses Playwright HAR captures and explainable heuristics.
- Produces Markdown reports with evidence levels, stability tables, and data-flow graphs.

## Evidence Levels

- Level 1 (Domain-level): third-party domain observed receiving requests.
- Level 2 (Parameter-level): identifier-like field observed in request/query/header/post data.
- Level 3 (Stability-level): identifier repeats within a run.
- Level 4 (Cross-domain reuse): same identifier hash appears on multiple domains.
- Level 5 (Cross-run persistence): same identifier hash persists across multiple runs.

## Quickstart

```bash
npm i
npx playwright install
npm run flowlens -- study --url https://example.com --runs 3 --scroll --waitMs 5000
```

## Scenario Modes

- `baseline`: default landing capture.
- `engaged`: scroll + one same-origin click/navigation.
- `ad-click`: injects attribution-like params (`utm_*`, `gclid`, `fbclid`) to test downstream propagation.

## CLI

```bash
npm run flowlens -- record --url https://example.com
npm run flowlens -- multi-run --url https://example.com --runs 3
npm run flowlens -- analyze --har data/runs/<timestamp>.har
npm run flowlens -- report --har data/runs/<timestamp>.har
npm run flowlens -- study --url https://example.com --runs 5 --scenario ad-click
npm run flowlens -- study-matrix --sites https://www.google.com,https://www.youtube.com --scenarios baseline,engaged,ad-click --runs 3 --retries 1 --navTimeoutMs 45000 --caseTimeoutMs 240000 --prefix matrix-demo
```

## Outputs

- `data/runs/<timestamp>-runN.har`
- `data/reports/<timestamp>.md`
- `data/reports/<timestamp>.mmd`
- `data/reports/<prefix>-summary.md` (matrix summary)
- `data/reports/<prefix>-ranking.csv` (matrix ranking table)

## Example Research Question

- Which identifier-like hashes persist across repeated visits to the same page?
- Which third-party domains repeatedly receive those hashes?
- Which scenario (baseline vs ad-click) increases cross-domain bridge signals most?

## Ethics + Limitations

- FlowLens is not a consumer privacy product and not a blocker.
- No bypassing protections; analysis is limited to captured network traffic.
- Evidence levels indicate confidence tiers, not proof of identity linkage.
- Raw identifier values are never printed; only redacted previews and hashes.
