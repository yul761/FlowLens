# FlowLens-Web Formal V1 Summary

Generated: 2026-02-15

## Scope

This formal V1 package includes four research tracks:

1. Matrix ranking (multi-site risk comparison)
2. A/B causal contrast (YouTube baseline vs ad-click)
3. Funnel stage progression (Google mobile search journey)
4. Longitudinal repeatability (Wikipedia baseline over 3 samples)

## Key Findings

### 1) Matrix ranking (cross-site, network evidence)

Sources: `formal-v1-fast-summary.md`, `formal-v1-fast-matrix-summary.md`

- High-exposure cases reached risk score ceilings in this run setup (notably NYTimes engaged/baseline/ad-click).
- YouTube baseline in matrix remained high (`85.51` to `97.76` depending on run batch).
- Amazon produced partial failures/timeouts in some scenarios, and those cases are explicitly marked as `failed` in ranking tables.

Interpretation:
The matrix can separate strong-signal cases from lower/failed cases and preserves failure evidence instead of hiding it.

### 2) A/B causal contrast (YouTube)

Source: `formal-v1-fast-ab.md`

- Treatment (`ad-click`) increased risk score vs control by **+0.32**.
- Treatment introduced **30 new identifier hashes**.
- Treatment introduced **4 new cross-domain bridge signals**.
- High-signal additions include click IDs (`gclid`, `fbclid`) and bridge keys across `google.ca` / `google.com`.

Interpretation:
The ad-click path measurably changes request-side identifier patterns and cross-domain linkage capability in this setup.

### 3) Funnel stage progression (Google mobile)

Source: `formal-v1-fast-funnel-summary.md`

- Risk by stage: landing **55.34** -> search **55.34** -> click **73.43** -> dwell **73.43** -> return **55.95**.
- The largest step-change is at **click**: **+18.09** vs prior stage.

Interpretation:
In this run configuration, user progression into click/dwell stages corresponds to higher data-flow risk than landing/search/return.

### 4) Longitudinal repeatability (Wikipedia)

Source: `formal-v1-fast-long-summary.md`

- 3 samples were consistent: risk **13.40** each.
- Level 5 persistence signals: **0**.
- Cross-domain IDs: **0**.

Interpretation:
The baseline content-site case was stable over repeated samples and showed low linkage signals in this environment.

## Evidence Posture

These reports support **network-level workflow claims**:

- observable differences by treatment (A/B),
- stage-dependent flow changes (funnel),
- repeatability or lack of persistence (longitudinal),
- cross-site ranking under identical tooling (matrix).

They do **not** alone prove ad decision internals or person-level identity resolution.

## Report Index

### Matrix
- `data/reports/formal-v1-fast-summary.md`
- `data/reports/formal-v1-fast-ranking.csv`
- `data/reports/formal-v1-fast-matrix-summary.md`
- `data/reports/formal-v1-fast-matrix-ranking.csv`

### A/B
- `data/reports/formal-v1-fast-ab.md`
- `data/reports/formal-v1-fast-ab-control-baseline.md`
- `data/reports/formal-v1-fast-ab-treatment-ad-click.md`

### Funnel
- `data/reports/formal-v1-fast-funnel-summary.md`
- `data/reports/formal-v1-fast-funnel-landing.md`
- `data/reports/formal-v1-fast-funnel-search.md`
- `data/reports/formal-v1-fast-funnel-click.md`
- `data/reports/formal-v1-fast-funnel-dwell.md`
- `data/reports/formal-v1-fast-funnel-return.md`

### Longitudinal
- `data/reports/formal-v1-fast-long-summary.md`
- `data/reports/formal-v1-fast-long-sample1.md`
- `data/reports/formal-v1-fast-long-sample2.md`
- `data/reports/formal-v1-fast-long-sample3.md`

