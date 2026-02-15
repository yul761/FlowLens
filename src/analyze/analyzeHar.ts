import path from "node:path";
import { trackerCategory } from "./classify";
import { etld1, isThirdParty } from "./domain";
import { assignEvidenceLevel, type EvidenceLevel } from "./evidence";
import { getEntries, hostnameFromUrl, inferPageUrlFromEntries, loadHar } from "./har";
import {
  extractIdentifierHits,
  profileIdentifierExtraction,
  type IdentifierExtractionProfile,
  type IdentifierHit,
} from "./identifiers";
import { analyzeReuse } from "./reuse";

export type DomainStat = {
  domain: string;
  requestCount: number;
  estimatedBytes: number;
  category: string;
  thirdParty: boolean;
};

export type IdentifierEvidenceHit = IdentifierHit & {
  evidenceLevel: EvidenceLevel;
  explanation: string;
  crossDomain: boolean;
};

export type IdentifierWorkflowRow = {
  hash: string;
  hashShort: string;
  primaryDomain: string;
  keys: string[];
  kinds: string[];
  score: number;
  evidenceLevel: EvidenceLevel;
  explanation: string;
  occurrences: number;
  domains: string[];
  crossDomain: boolean;
  runCount: number;
  totalRuns: number;
};

export type BridgeSignal = {
  hashShort: string;
  domains: string[];
  occurrences: number;
  evidenceLevel: EvidenceLevel;
  explanation: string;
  keys: string[];
};

export type HarAnalysis = {
  harPath: string;
  pageUrl: string;
  totalRequests: number;
  firstPartyRequests: number;
  thirdPartyRequests: number;
  thirdPartyPercent: number;
  topDomains: DomainStat[];
  domainLevelEvidence: DomainStat[];
  trackerCounts: Record<string, number>;
  identifierHits: IdentifierEvidenceHit[];
  workflowIdentifiers: IdentifierWorkflowRow[];
  bridgeSignals: BridgeSignal[];
  workflowSummary: {
    uniqueIdentifierCount: number;
    repeatedIdentifierCount: number;
    crossDomainIdentifierCount: number;
    persistentIdentifierCount: number;
  };
  qualitySignals: IdentifierExtractionProfile;
  reuse: ReturnType<typeof analyzeReuse>;
  evidenceSummary: Record<"1" | "2" | "3" | "4" | "5", number>;
};

export type AnalyzeHarOptions = {
  runPresenceByHash?: Map<string, number>;
  totalRuns?: number;
};

export function analyzeHar(harPath: string, pageUrl?: string, options?: AnalyzeHarOptions): HarAnalysis {
  const har = loadHar(harPath);
  const entries = getEntries(har);
  const resolvedPageUrl = pageUrl || inferPageUrlFromEntries(entries);
  const pageDomain = etld1(hostnameFromUrl(resolvedPageUrl));

  const totalRequests = entries.length;
  const thirdPartyRequests = resolvedPageUrl
    ? entries.filter((e) => isThirdParty(resolvedPageUrl, e.request.url)).length
    : 0;
  const firstPartyRequests = totalRequests - thirdPartyRequests;

  const domainMap = new Map<string, DomainStat>();
  const trackerCounts: Record<string, number> = {
    ads: 0,
    analytics: 0,
    social: 0,
    unknown: 0,
  };

  for (const entry of entries) {
    const host = hostnameFromUrl(entry.request.url);
    const domain = etld1(host) || "unknown";
    const category = trackerCategory(domain);
    const thirdParty = resolvedPageUrl ? domain !== pageDomain : false;

    trackerCounts[category] = (trackerCounts[category] ?? 0) + 1;

    const current = domainMap.get(domain) ?? {
      domain,
      requestCount: 0,
      estimatedBytes: 0,
      category,
      thirdParty,
    };

    current.requestCount += 1;
    current.estimatedBytes += Math.max(0, entry.response.content.size ?? 0);
    current.category = category;
    current.thirdParty = thirdParty;
    domainMap.set(domain, current);
  }

  const topDomains = [...domainMap.values()].sort((a, b) => {
    if (b.requestCount !== a.requestCount) {
      return b.requestCount - a.requestCount;
    }
    return b.estimatedBytes - a.estimatedBytes;
  });

  const domainLevelEvidence = topDomains.filter((d) => d.thirdParty);
  const qualitySignals = profileIdentifierExtraction(entries);
  const rawIdentifierHits = extractIdentifierHits(entries);
  const reuse = analyzeReuse(rawIdentifierHits);

  const byHash = new Map<string, IdentifierHit[]>();
  const byHashDomainCount = new Map<string, number>();
  const byHashDomainOccurrences = new Map<string, Map<string, number>>();

  for (const hit of rawIdentifierHits) {
    const group = byHash.get(hit.valueHash) ?? [];
    group.push(hit);
    byHash.set(hit.valueHash, group);

    const domainCounts = byHashDomainOccurrences.get(hit.valueHash) ?? new Map<string, number>();
    domainCounts.set(hit.domain, (domainCounts.get(hit.domain) ?? 0) + 1);
    byHashDomainOccurrences.set(hit.valueHash, domainCounts);
    byHashDomainCount.set(hit.valueHash, domainCounts.size);
  }

  const evidenceSummary: Record<"1" | "2" | "3" | "4" | "5", number> = {
    "1": domainLevelEvidence.length,
    "2": 0,
    "3": 0,
    "4": 0,
    "5": 0,
  };

  const workflowIdentifiers: IdentifierWorkflowRow[] = [];
  for (const [hash, groupedHits] of byHash.entries()) {
    const first = groupedHits[0];
    const domains = [...new Set(groupedHits.map((h) => h.domain))].sort();
    const keys = [...new Set(groupedHits.map((h) => h.key))].sort();
    const kinds = [...new Set(groupedHits.map((h) => h.kind))].sort();
    const occurrences = groupedHits.length;
    const primaryDomain = first?.domain ?? "unknown";
    const runCount = options?.runPresenceByHash?.get(hash) ?? 1;
    const totalRuns = options?.totalRuns ?? 1;

    const evidence = assignEvidenceLevel({
      hashOccurrences: occurrences,
      domainOccurrences: groupedHits.filter((h) => h.domain === primaryDomain).length,
      domainCount: domains.length,
      runCount,
      totalRuns,
    });

    evidenceSummary[String(evidence.level) as "2" | "3" | "4" | "5"] += 1;

    workflowIdentifiers.push({
      hash,
      hashShort: hash.slice(0, 12),
      primaryDomain,
      keys,
      kinds,
      score: Math.max(...groupedHits.map((h) => h.score)),
      evidenceLevel: evidence.level,
      explanation: evidence.explanation,
      occurrences,
      domains,
      crossDomain: domains.length >= 2,
      runCount,
      totalRuns,
    });
  }

  workflowIdentifiers.sort((a, b) => {
    if (b.evidenceLevel !== a.evidenceLevel) {
      return b.evidenceLevel - a.evidenceLevel;
    }
    if (b.occurrences !== a.occurrences) {
      return b.occurrences - a.occurrences;
    }
    return b.score - a.score;
  });

  const bridgeSignals: BridgeSignal[] = workflowIdentifiers
    .filter((row) => row.crossDomain)
    .slice(0, 20)
    .map((row) => ({
      hashShort: row.hashShort,
      domains: row.domains,
      occurrences: row.occurrences,
      evidenceLevel: row.evidenceLevel,
      explanation: row.explanation,
      keys: row.keys,
    }));

  const workflowSummary = {
    uniqueIdentifierCount: workflowIdentifiers.length,
    repeatedIdentifierCount: workflowIdentifiers.filter((row) => row.occurrences >= 2).length,
    crossDomainIdentifierCount: workflowIdentifiers.filter((row) => row.crossDomain).length,
    persistentIdentifierCount: workflowIdentifiers.filter(
      (row) => row.totalRuns >= 2 && row.runCount >= 2,
    ).length,
  };

  const identifierHits: IdentifierEvidenceHit[] = rawIdentifierHits.map((hit) => {
    const hashOccurrences = byHash.get(hit.valueHash)?.length ?? 1;
    const domainCounts = byHashDomainOccurrences.get(hit.valueHash) ?? new Map<string, number>();
    const domainOccurrences = domainCounts.get(hit.domain) ?? 1;
    const domainCount = byHashDomainCount.get(hit.valueHash) ?? 1;

    const evidence = assignEvidenceLevel({
      hashOccurrences,
      domainOccurrences,
      domainCount,
      runCount: options?.runPresenceByHash?.get(hit.valueHash),
      totalRuns: options?.totalRuns,
    });

    return {
      ...hit,
      evidenceLevel: evidence.level,
      explanation: evidence.explanation,
      crossDomain: domainCount >= 2,
    };
  });

  return {
    harPath: path.resolve(harPath),
    pageUrl: resolvedPageUrl,
    totalRequests,
    firstPartyRequests,
    thirdPartyRequests,
    thirdPartyPercent: totalRequests ? (thirdPartyRequests / totalRequests) * 100 : 0,
    topDomains,
    domainLevelEvidence,
    trackerCounts,
    identifierHits,
    workflowIdentifiers,
    bridgeSignals,
    workflowSummary,
    qualitySignals,
    reuse,
    evidenceSummary,
  };
}

function parseArgs(argv: string[]): { har: string; url?: string } {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = "true";
    }
  }

  if (!out.har) {
    throw new Error("Usage: ts-node src/analyze/analyzeHar.ts --har <path> [--url <url>]");
  }

  return { har: out.har, url: out.url };
}

if (require.main === module) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const summary = analyzeHar(args.har, args.url);

    const result = {
      pageUrl: summary.pageUrl,
      totalRequests: summary.totalRequests,
      firstPartyRequests: summary.firstPartyRequests,
      thirdPartyRequests: summary.thirdPartyRequests,
      thirdPartyPercent: Number(summary.thirdPartyPercent.toFixed(2)),
      level1DomainEvidence: summary.domainLevelEvidence.length,
      trackerCounts: summary.trackerCounts,
      identifierCandidates: summary.identifierHits.length,
      evidenceSummary: summary.evidenceSummary,
      topDomains: summary.topDomains.slice(0, 10),
    };

    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exit(1);
  }
}
