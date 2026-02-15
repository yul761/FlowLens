import type { HarAnalysis } from "./analyzeHar";

export function computeRiskScore(analysis: HarAnalysis): number {
  const base =
    analysis.thirdPartyPercent * 0.25 +
    analysis.domainLevelEvidence.length * 1.8 +
    analysis.workflowSummary.repeatedIdentifierCount * 0.9 +
    analysis.workflowSummary.crossDomainIdentifierCount * 4 +
    analysis.workflowSummary.persistentIdentifierCount * 6 +
    analysis.topDomains.filter((d) => d.thirdParty && d.category !== "unknown").length * 2.2 +
    analysis.qualitySignals.acceptedHighValue * 0.35;

  return Math.min(100, Number(base.toFixed(2)));
}
