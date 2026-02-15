import type { IdentifierHit } from "./identifiers";

export type DiffSummary = {
  threshold: number;
  persisted: { hash: string; countA: number; countB: number; total: number }[];
  runAOnly: string[];
  runBOnly: string[];
};

export function diffIdentifierRuns(
  runAHits: IdentifierHit[],
  runBHits: IdentifierHit[],
  threshold = 0.7,
): DiffSummary {
  const a = countFiltered(runAHits, threshold);
  const b = countFiltered(runBHits, threshold);

  const persisted: { hash: string; countA: number; countB: number; total: number }[] = [];
  const runAOnly: string[] = [];
  const runBOnly: string[] = [];

  for (const hash of a.keys()) {
    if (b.has(hash)) {
      const countA = a.get(hash) ?? 0;
      const countB = b.get(hash) ?? 0;
      persisted.push({ hash, countA, countB, total: countA + countB });
    } else {
      runAOnly.push(hash);
    }
  }

  for (const hash of b.keys()) {
    if (!a.has(hash)) {
      runBOnly.push(hash);
    }
  }

  persisted.sort((x, y) => y.total - x.total);
  runAOnly.sort();
  runBOnly.sort();

  return {
    threshold,
    persisted,
    runAOnly,
    runBOnly,
  };
}

function countFiltered(hits: IdentifierHit[], threshold: number): Map<string, number> {
  const map = new Map<string, number>();
  for (const hit of hits) {
    if (hit.score < threshold) {
      continue;
    }
    map.set(hit.valueHash, (map.get(hit.valueHash) ?? 0) + 1);
  }
  return map;
}
