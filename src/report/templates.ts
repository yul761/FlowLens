import type { HarAnalysis } from "../analyze/analyzeHar";
import type { StabilityRow } from "../analyze/stability";

export type ExperimentMeta = {
  url: string;
  timestamp: string;
  runs: number;
  headful: boolean;
  waitMs: number;
  scroll: boolean;
  harPath: string;
};

export function buildMarkdownReport(args: {
  meta: ExperimentMeta;
  analysis: HarAnalysis;
  mermaid: string;
  stabilityRows: StabilityRow[];
}): string {
  const { meta, analysis, mermaid, stabilityRows } = args;
  const level1Domains = analysis.domainLevelEvidence.slice(0, 30);
  const topIdentifierHits = analysis.identifierHits.slice(0, 30);
  const topStabilityRows = stabilityRows.slice(0, 25);

  return [
    "# FlowLens-Web Research Report",
    "",
    "## 1) Experiment Setup",
    "",
    `- URL: ${meta.url}`,
    `- Timestamp: ${meta.timestamp}`,
    `- Runs: ${meta.runs}`,
    `- Mode: ${meta.headful ? "headful" : "headless"}`,
    `- waitMs: ${meta.waitMs}`,
    `- scroll: ${meta.scroll}`,
    `- Primary HAR: ${meta.harPath}`,
    "",
    "## 2) Domain-level Evidence (Level 1)",
    "",
    "| Domain | Category | Request Count |",
    "|---|---|---:|",
    ...level1Domains.map((d) => `| ${d.domain} | ${d.category} | ${d.requestCount} |`),
    "",
    "## 3) Identifier Candidates",
    "",
    "| Domain | Key | Kind | Evidence Level | Explanation | Occurrences | Cross-domain? |",
    "|---|---|---|---:|---|---:|---|",
    ...topIdentifierHits.map(
      (hit) =>
        `| ${hit.domain} | ${escapePipe(hit.key)} | ${hit.kind} | ${hit.evidenceLevel} | ${escapePipe(hit.explanation)} | ${hit.occurrences} | ${hit.crossDomain ? "yes" : "no"} |`,
    ),
    "",
    "## 4) Stability Ranking",
    "",
    "| Hash (short) | Stability Score | Run Count | Domains Involved |",
    "|---|---:|---:|---:|",
    ...topStabilityRows.map(
      (row) =>
        `| ${row.hash.slice(0, 12)} | ${row.stabilityScore.toFixed(2)} | ${row.runCount} | ${row.domains.length} |`,
    ),
    ...(topStabilityRows.length === 0 ? ["| none | 0.00 | 0 | 0 |"] : []),
    "",
    "## 5) Data Flow Graph",
    "",
    "```mermaid",
    mermaid,
    "```",
    "",
    "## 6) Evidence Summary",
    "",
    "| Level | Signal Count |",
    "|---|---:|",
    `| Level 1 | ${analysis.evidenceSummary["1"]} |`,
    `| Level 2 | ${analysis.evidenceSummary["2"]} |`,
    `| Level 3 | ${analysis.evidenceSummary["3"]} |`,
    `| Level 4 | ${analysis.evidenceSummary["4"]} |`,
    `| Level 5 | ${analysis.evidenceSummary["5"]} |`,
    "",
    "## 7) Research Notes",
    "",
    "- Identifier detection uses explainable heuristic rules and can produce false positives.",
    "- Evidence levels represent confidence tiers, not proof of identity linkage.",
    "- Stability reflects network-observed hash persistence across runs only.",
    "- Raw identifier values are never printed; only hashes and redacted previews are used.",
    "- FlowLens is a research visualization tool, not a blocker or exploit system.",
    "",
  ].join("\n");
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, "\\|");
}
