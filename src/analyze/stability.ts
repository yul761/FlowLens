import { getEntries, loadHar } from "./har";
import { extractIdentifierHits } from "./identifiers";

export type StabilityRow = {
  hash: string;
  stabilityScore: number;
  runCount: number;
  domains: string[];
  keys: string[];
  totalOccurrences: number;
};

export type StabilitySummary = {
  totalRuns: number;
  rows: StabilityRow[];
  runPresenceByHash: Map<string, number>;
};

export function analyzeStability(harPaths: string[], threshold = 0.7): StabilitySummary {
  const map = new Map<
    string,
    {
      runs: Set<number>;
      domains: Set<string>;
      keys: Set<string>;
      totalOccurrences: number;
    }
  >();

  harPaths.forEach((harPath, index) => {
    const entries = getEntries(loadHar(harPath));
    const hits = extractIdentifierHits(entries).filter((hit) => hit.score >= threshold);

    const seenHashesThisRun = new Set<string>();

    for (const hit of hits) {
      const item = map.get(hit.valueHash) ?? {
        runs: new Set<number>(),
        domains: new Set<string>(),
        keys: new Set<string>(),
        totalOccurrences: 0,
      };

      item.domains.add(hit.domain);
      item.keys.add(hit.key);
      item.totalOccurrences += 1;

      if (!seenHashesThisRun.has(hit.valueHash)) {
        item.runs.add(index);
        seenHashesThisRun.add(hit.valueHash);
      }

      map.set(hit.valueHash, item);
    }
  });

  const totalRuns = harPaths.length;
  const rows: StabilityRow[] = [...map.entries()].map(([hash, item]) => ({
    hash,
    stabilityScore: totalRuns > 0 ? item.runs.size / totalRuns : 0,
    runCount: item.runs.size,
    domains: [...item.domains].sort(),
    keys: [...item.keys].sort(),
    totalOccurrences: item.totalOccurrences,
  }));

  rows.sort((a, b) => {
    if (b.stabilityScore !== a.stabilityScore) {
      return b.stabilityScore - a.stabilityScore;
    }
    if (b.runCount !== a.runCount) {
      return b.runCount - a.runCount;
    }
    return b.totalOccurrences - a.totalOccurrences;
  });

  const runPresenceByHash = new Map<string, number>(rows.map((row) => [row.hash, row.runCount]));

  return {
    totalRuns,
    rows,
    runPresenceByHash,
  };
}
