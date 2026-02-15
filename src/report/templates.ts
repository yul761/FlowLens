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
  const workflowIdentifiers = analysis.workflowIdentifiers.slice(0, 30);
  const bridgeSignals = analysis.bridgeSignals.slice(0, 20);
  const topStabilityRows = stabilityRows.slice(0, 25);

  const adTechPathRows = analysis.topDomains
    .filter((d) => d.thirdParty && d.category !== "unknown")
    .slice(0, 20);

  const identityNarratives = buildIdentityNarratives(analysis, topStabilityRows);
  const evidenceVsClaimRows = buildEvidenceVsClaimRows(analysis, topStabilityRows.length > 0);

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
    "## 2) Tracking Workflow Summary",
    "",
    `- Unique identifier hashes: **${analysis.workflowSummary.uniqueIdentifierCount}**`,
    `- Repeated in-run identifiers (>=2 occurrences): **${analysis.workflowSummary.repeatedIdentifierCount}**`,
    `- Cross-domain reused identifiers: **${analysis.workflowSummary.crossDomainIdentifierCount}**`,
    `- Cross-run persistent identifiers: **${analysis.workflowSummary.persistentIdentifierCount}**`,
    "",
    "## 3) Ad Tech Path (Browser -> Site -> Ad/Analytics/Social)",
    "",
    "| First-party | Third-party | Category | Requests |",
    "|---|---|---|---:|",
    ...adTechPathRows.map((row) => `| ${primaryDomain(meta.url)} | ${row.domain} | ${row.category} | ${row.requestCount} |`),
    ...(adTechPathRows.length === 0 ? ["| no strong ad-tech endpoint detected | - | - | 0 |"] : []),
    "",
    "## 4) Identity Bridge Narrative",
    "",
    ...identityNarratives.map((line) => `- ${line}`),
    "",
    "## 5) Evidence vs Claim",
    "",
    "| Evidence Observed | Claim You Can Make | Claim You Should Not Make |",
    "|---|---|---|",
    ...evidenceVsClaimRows.map(
      (row) =>
        `| ${escapePipe(row.evidence)} | ${escapePipe(row.allowedClaim)} | ${escapePipe(row.disallowedClaim)} |`,
    ),
    "",
    "## 6) Domain-level Evidence (Level 1)",
    "",
    "| Domain | Category | Request Count |",
    "|---|---|---:|",
    ...level1Domains.map((d) => `| ${d.domain} | ${d.category} | ${d.requestCount} |`),
    ...(level1Domains.length === 0 ? ["| none | - | 0 |"] : []),
    "",
    "## 7) Unique Identifier Signals (Workflow View)",
    "",
    "| Hash | Primary Domain | Keys | Kinds | Evidence | Occurrences | Domains | Explanation |",
    "|---|---|---|---|---:|---:|---:|---|",
    ...workflowIdentifiers.map(
      (row) =>
        `| ${row.hashShort} | ${row.primaryDomain} | ${escapePipe(row.keys.join(", "))} | ${row.kinds.join(", ")} | ${row.evidenceLevel} | ${row.occurrences} | ${row.domains.length} | ${escapePipe(row.explanation)} |`,
    ),
    ...(workflowIdentifiers.length === 0 ? ["| none | - | - | - | 0 | 0 | 0 | no identifier-like signal detected |"] : []),
    "",
    "## 8) Cross-domain Bridge Signals",
    "",
    "| Hash | Domains | Occurrences | Evidence | Keys |",
    "|---|---|---:|---:|---|",
    ...bridgeSignals.map(
      (signal) =>
        `| ${signal.hashShort} | ${escapePipe(signal.domains.join(", "))} | ${signal.occurrences} | ${signal.evidenceLevel} | ${escapePipe(signal.keys.join(", "))} |`,
    ),
    ...(bridgeSignals.length === 0 ? ["| none | - | 0 | 0 | - |"] : []),
    "",
    "## 9) Stability Ranking",
    "",
    "| Hash (short) | Stability Score | Run Count | Domains Involved |",
    "|---|---:|---:|---:|",
    ...topStabilityRows.map(
      (row) =>
        `| ${row.hash.slice(0, 12)} | ${row.stabilityScore.toFixed(2)} | ${row.runCount} | ${row.domains.length} |`,
    ),
    ...(topStabilityRows.length === 0 ? ["| none | 0.00 | 0 | 0 |"] : []),
    "",
    "## 10) Data Flow Graph",
    "",
    "```mermaid",
    mermaid,
    "```",
    "",
    "## 11) Evidence Summary (Unique Signals)",
    "",
    "| Level | Signal Count |",
    "|---|---:|",
    `| Level 1 | ${analysis.evidenceSummary["1"]} |`,
    `| Level 2 | ${analysis.evidenceSummary["2"]} |`,
    `| Level 3 | ${analysis.evidenceSummary["3"]} |`,
    `| Level 4 | ${analysis.evidenceSummary["4"]} |`,
    `| Level 5 | ${analysis.evidenceSummary["5"]} |`,
    "",
    "## 12) Research Notes",
    "",
    "- Identifier detection uses explainable heuristic rules and can produce false positives.",
    "- Evidence levels represent confidence tiers, not proof of identity linkage.",
    "- Stability reflects network-observed hash persistence across runs only.",
    "- Raw identifier values are never printed; only hashes and redacted previews are used.",
    "- FlowLens is a research visualization tool, not a blocker or exploit system.",
    "",
  ].join("\n");
}

type EvidenceClaimRow = {
  evidence: string;
  allowedClaim: string;
  disallowedClaim: string;
};

function buildEvidenceVsClaimRows(analysis: HarAnalysis, hasStabilityTable: boolean): EvidenceClaimRow[] {
  const rows: EvidenceClaimRow[] = [];
  const repeated = analysis.workflowSummary.repeatedIdentifierCount;
  const crossDomain = analysis.workflowSummary.crossDomainIdentifierCount;

  rows.push({
    evidence: `${analysis.evidenceSummary["1"]} third-party domains observed receiving requests.`,
    allowedClaim: "This site sends network traffic to third-party infrastructure.",
    disallowedClaim: "Every third-party endpoint is doing behavioral ad targeting.",
  });

  rows.push({
    evidence: `${repeated} identifier hashes repeated in-run.`,
    allowedClaim: repeated > 0
      ? "Stable request-side identifiers exist within this session."
      : "No strong repeated identifier signal was observed in this run.",
    disallowedClaim: "These identifiers uniquely identify a real-world person.",
  });

  rows.push({
    evidence: `${crossDomain} hashes appeared on multiple domains.`,
    allowedClaim: crossDomain > 0
      ? "Cross-domain reuse signals exist and may support linkage."
      : "No strong cross-domain identifier bridge was observed in this run.",
    disallowedClaim: "Cross-site identity matching is definitively happening.",
  });

  rows.push({
    evidence: hasStabilityTable
      ? `${analysis.workflowSummary.persistentIdentifierCount} hashes persisted across runs.`
      : "Single-run capture only; no cross-run persistence evidence.",
    allowedClaim: hasStabilityTable
      ? "Persistent identifiers are likely long-lived in this setup."
      : "Need multi-run capture to evaluate persistence.",
    disallowedClaim: "Ad conversion attribution was definitively executed by this run.",
  });

  return rows;
}

function buildIdentityNarratives(analysis: HarAnalysis, stabilityRows: StabilityRow[]): string[] {
  const lines: string[] = [];

  const topBridge = analysis.bridgeSignals[0];
  if (topBridge) {
    lines.push(
      `Observed cross-domain hash ${topBridge.hashShort} across ${topBridge.domains.length} domains (${topBridge.domains.join(", ")}); this is compatible with identity/attribution bridging behavior.`,
    );
  } else {
    lines.push("No strong cross-domain hash reuse was observed in this capture.");
  }

  const topRepeated = analysis.workflowIdentifiers.find((row) => row.occurrences >= 2);
  if (topRepeated) {
    lines.push(
      `Hash ${topRepeated.hashShort} repeated ${topRepeated.occurrences} times with keys [${topRepeated.keys.join(", ")}], indicating stable in-session identifier transmission.`,
    );
  } else {
    lines.push("No repeated identifier-like hash was observed within this run.");
  }

  const topStable = stabilityRows[0];
  if (topStable) {
    lines.push(
      `Top cross-run stable hash ${topStable.hash.slice(0, 12)} has stability score ${topStable.stabilityScore.toFixed(2)} across ${topStable.runCount} runs.`,
    );
  } else {
    lines.push("Cross-run stability is unavailable or no hash met persistence threshold in provided runs.");
  }

  lines.push("These observations are network-level signals and do not independently prove ad decision logic.");
  return lines;
}

function primaryDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, "\\|");
}
