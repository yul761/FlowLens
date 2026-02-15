# FlowLens-Web Full Batch Overall Summary

Generated: 2026-02-15

Batch target:
- 10 sites
- scenarios: baseline, engaged, ad-click
- runs per scenario: 3
- navTimeoutMs: 45000
- caseTimeoutMs: 240000

## Run Status by Site

| Site | Status | Summary |
|---|---|---|
| google.com | ok | `data/reports/formal-v1-full-google-summary.md` |
| youtube.com | ok | `data/reports/formal-v1-full-youtube-summary.md` |
| wikipedia.org | ok | `data/reports/formal-v1-full-wikipedia-summary.md` |
| amazon.com | failed (all scenarios) | `data/reports/formal-v1-full-amazon-summary.md` |
| facebook.com | ok | `data/reports/formal-v1-full-facebook-summary.md` |
| instagram.com | ok | `data/reports/formal-v1-full-instagram-summary.md` |
| x.com | ok | `data/reports/formal-v1-full-x-summary.md` |
| reddit.com | ok | `data/reports/formal-v1-full-reddit-summary.md` |
| linkedin.com | ok | `data/reports/formal-v1-full-linkedin-summary.md` |
| apple.com | ok | `data/reports/formal-v1-full-apple-summary.md` |

## High-level Findings

- 9/10 sites produced complete scenario outputs under full settings.
- `amazon.com` repeatedly hit timeout/browser-close failures in this environment and is explicitly marked failed in its matrix summary.
- High-signal social/media cases in this batch include YouTube, Instagram, LinkedIn, and X, each showing strong risk scores and identifier evidence.
- Lower-signal content cases in this batch include Wikipedia and many Reddit baseline/engaged runs.

## Site Index

### Google
- `data/reports/formal-v1-full-google-summary.md`
- `data/reports/formal-v1-full-google-ranking.csv`

### YouTube
- `data/reports/formal-v1-full-youtube-summary.md`
- `data/reports/formal-v1-full-youtube-ranking.csv`

### Wikipedia
- `data/reports/formal-v1-full-wikipedia-summary.md`
- `data/reports/formal-v1-full-wikipedia-ranking.csv`

### Amazon
- `data/reports/formal-v1-full-amazon-summary.md`
- `data/reports/formal-v1-full-amazon-ranking.csv`

### Facebook
- `data/reports/formal-v1-full-facebook-summary.md`
- `data/reports/formal-v1-full-facebook-ranking.csv`

### Instagram
- `data/reports/formal-v1-full-instagram-summary.md`
- `data/reports/formal-v1-full-instagram-ranking.csv`

### X
- `data/reports/formal-v1-full-x-summary.md`
- `data/reports/formal-v1-full-x-ranking.csv`

### Reddit
- `data/reports/formal-v1-full-reddit-summary.md`
- `data/reports/formal-v1-full-reddit-ranking.csv`

### LinkedIn
- `data/reports/formal-v1-full-linkedin-summary.md`
- `data/reports/formal-v1-full-linkedin-ranking.csv`

### Apple
- `data/reports/formal-v1-full-apple-summary.md`
- `data/reports/formal-v1-full-apple-ranking.csv`

## Notes

- Risk and evidence metrics are network-observed indicators, not direct proof of ad decision internals.
- Failures are preserved as data and should be interpreted as environment/site-access constraints in this run.
