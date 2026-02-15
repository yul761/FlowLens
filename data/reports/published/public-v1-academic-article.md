# FlowLens-Web: A HAR-Based Observational Framework for Web Data-Flow Analysis

## Abstract
FlowLens-Web is a reproducible, non-invasive workflow for analyzing web data flows from browser HAR traces. The framework combines scenario-controlled browsing (baseline, engaged, ad-click), identifier-signal extraction, reuse/persistence analysis, and evidence-tier reporting. In a 10-site batch, 9 sites produced complete scenario outputs and 1 site showed repeated runtime failures in the tested environment. Results show clear cross-site and cross-scenario heterogeneity in network-level linkage signals. The system supports comparative claims about observable data-flow intensity and stability, while explicitly avoiding unsupported claims about internal ad-decision logic or person-level identity resolution.

**Keywords:** web measurement, tracking signals, HAR analysis, reproducibility, privacy research

## 1. Introduction
Understanding web tracking requires more than listing third-party domains. A stronger approach is to separate evidence into levels: where requests go, what identifier-like fields appear, and how those fields recur within and across contexts.

FlowLens-Web is designed as a practical research instrument for this purpose. It uses browser automation and HAR capture to produce repeatable, scenario-sensitive measurements and interpretable reports for technical and public communication.

This article reports the framework design and a full-batch run across ten popular sites.

### 1.1 Research Questions
- **RQ1:** How does third-party exposure vary by site and scenario?
- **RQ2:** How often do identifier-like fields appear in request data?
- **RQ3:** How frequently do identifier hashes repeat in-run, cross domains, and across runs?
- **RQ4:** Do controlled behavior changes produce measurable signal deltas?

## 2. Methods
### 2.1 System Overview
FlowLens-Web pipeline:
1. Automated browsing with Playwright (Chromium).
2. HAR recording for each run.
3. Request-level parsing and normalization.
4. Identifier-signal extraction with explainable heuristics.
5. Evidence-level assignment (L1-L5).
6. Per-case reporting (Markdown + Mermaid) and matrix summaries.

**Figure 1. System Pipeline (Placeholder).**
![Figure 1 placeholder: FlowLens-Web pipeline from browser session to HAR, feature extraction, evidence scoring, and report generation.](./figures/figure1-pipeline-placeholder.svg)

### 2.2 Experimental Design
- Sites: 10
- Scenarios: `baseline`, `engaged`, `ad-click`
- Target repeats: 3 runs per scenario
- Timeout controls and retry logic enabled

Additional companion analyses used in the same framework:
- A/B comparison (baseline vs ad-click)
- Funnel progression (landing -> search -> click -> dwell -> return)
- Longitudinal repeats

### 2.3 Evidence Model
- **Level 1 (Domain-level):** third-party endpoint observed
- **Level 2 (Parameter-level):** identifier-like field observed
- **Level 3 (Stability-level):** repeated hash within run
- **Level 4 (Cross-domain reuse):** same hash across multiple domains
- **Level 5 (Cross-run persistence):** same hash across runs

### 2.4 Identifier Handling and Safety
Identifier candidates are detected from query params, selected headers, and textual request bodies using key/pattern heuristics (e.g., click IDs, UUID-like, long tokens). Raw values are never published; only redacted previews and cryptographic hashes are retained for equality and reuse analysis.

### 2.5 Aggregated Metrics
Each case reports:
- third-party ratio and domain counts
- evidence-level counts (L1-L5)
- bridge signals (cross-domain hash reuse)
- stability ranking (cross-run)
- composite risk score with run-aware summary statistics

**Figure 2. Evidence Ladder (Placeholder).**
![Figure 2 placeholder: Evidence levels L1-L5 with increasing confidence from domain observation to cross-run persistence.](./figures/figure2-evidence-ladder-placeholder.svg)

## 3. Results
### 3.1 Batch Completion
- Complete outputs: 9/10 sites
- Constrained site: Amazon (timeouts/session closure under tested environment), preserved as explicit failed evidence

This is important methodologically: failures were retained in summaries rather than discarded.

### 3.2 Cross-Site Heterogeneity
Observed signal intensity differed substantially across sites and scenarios. In this batch, several social/media/platform cases showed stronger identifier and reuse signals, while some content-centric cases showed weaker or near-zero signals in multiple scenarios.

### 3.3 Scenario Effects
Scenario transitions changed observed signals in multiple cases:
- A/B runs showed treatment-side increases in new hashes and bridge-like signals.
- Funnel runs often showed step increases after click/dwell transitions.

These results are consistent with interaction-sensitive activation of request-side metadata pathways.

### 3.4 Stability Patterns
Longitudinal and repeated-run views showed mixed behavior:
- some cases remained stably low-signal,
- others showed recurring hashes consistent with stronger persistence evidence.

**Figure 3. Cross-Site Matrix Ranking (Placeholder).**
![Figure 3 placeholder: Site-scenario matrix ranked by risk score with failure annotations and confidence ranges.](./figures/figure3-matrix-ranking-placeholder.svg)

**Figure 4. Funnel Delta Example (Placeholder).**
![Figure 4 placeholder: Stage-wise risk deltas (landing, search, click, dwell, return) showing largest increases at interaction transitions.](./figures/figure4-funnel-delta-placeholder.svg)

## 4. Discussion
### 4.1 What the Evidence Supports
The current evidence supports network-level claims:
- measurable variation in observable linkage signals across sites and scenarios,
- behavior-dependent changes in identifier signal intensity,
- reproducible detection of reuse/persistence patterns under controlled runs.

### 4.2 What the Evidence Does Not Prove
This framework does not independently prove:
- platform-internal ad decision mechanics,
- person-level identity resolution,
- universal behavior across all regions/devices/account states.

### 4.3 Practical Implications
FlowLens-Web is suitable for transparency-oriented audits, comparative studies, and public-interest communication where reproducibility and interpretation boundaries are both required.

## 5. Limitations
1. **Environment sensitivity:** browser mode, network path, and runtime constraints can affect outcomes.
2. **Site-specific runtime failures:** complex anti-automation or heavy pages can reduce coverage.
3. **Heuristic extraction limits:** false positives/negatives remain possible.
4. **No deep authenticated branch in this batch:** login/consent-state effects may be under-sampled.
5. **HAR-layer scope only:** backend-only logic is out of direct observational scope.

## 6. Conclusion
FlowLens-Web provides a practical middle ground between anecdotal tracking claims and invasive reverse engineering. It enables layered, reproducible, and scenario-aware network evidence reporting. In this batch, most sites yielded analyzable outputs with clear heterogeneity and behavior-linked deltas. Future work should expand temporal windows, environment robustness, and single-variable causal controls.

## 7. Reproducibility Notes (Publication-Friendly)
For Medium/dev.to publication, avoid local file links and instead provide:
- a public repository URL,
- a tagged release/commit hash,
- a dataset manifest (report filenames and metadata),
- command snippets for one-click reproduction.

Suggested minimal reproducibility block:
```bash
npm i
npx playwright install chromium
npm run flowlens -- study-matrix --sites <site-list> --scenarios baseline,engaged,ad-click --runs 3
```

## References
[1] Playwright Documentation. Microsoft. https://playwright.dev/

[2] HTTP Archive (HAR) Format (W3C Web Performance Working Group draft resources and historical tooling references).

[3] tldts: Domain name parser for JavaScript/TypeScript. https://github.com/remusao/tldts

[4] Rescorla, E. et al. Hypertext Transfer Protocol (HTTP/1.1): Semantics and Content. RFC 7231.

[5] Narayanan, A., Felten, E. W. (2014). No Silver Bullet: De-Identification Still Doesn’t Work.

