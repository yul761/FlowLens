import type { IdentifierHit } from "./identifiers";

export type ReuseSummary = {
  byHash: Map<string, ReuseRecord>;
  crossDomain: ReuseRecord[];
  repeatedWithinDomain: ReuseRecord[];
};

export type ReuseRecord = {
  valueHash: string;
  count: number;
  hosts: string[];
  domains: string[];
  maxPerDomain: number;
  sampleKeys: string[];
};

export function analyzeReuse(hits: IdentifierHit[], repeatThreshold = 3): ReuseSummary {
  const byHash = new Map<string, {
    count: number;
    hosts: Set<string>;
    domains: Map<string, number>;
    keys: Set<string>;
  }>();

  for (const hit of hits) {
    const item = byHash.get(hit.valueHash) ?? {
      count: 0,
      hosts: new Set<string>(),
      domains: new Map<string, number>(),
      keys: new Set<string>(),
    };

    item.count += 1;
    item.hosts.add(hit.host);
    item.domains.set(hit.domain, (item.domains.get(hit.domain) ?? 0) + 1);
    item.keys.add(hit.key);
    byHash.set(hit.valueHash, item);
  }

  const records: ReuseRecord[] = [...byHash.entries()].map(([valueHash, item]) => ({
    valueHash,
    count: item.count,
    hosts: [...item.hosts].sort(),
    domains: [...item.domains.keys()].sort(),
    maxPerDomain: Math.max(...item.domains.values()),
    sampleKeys: [...item.keys].slice(0, 5),
  }));

  records.sort((a, b) => b.count - a.count);

  return {
    byHash: new Map(records.map((r) => [r.valueHash, r])),
    crossDomain: records.filter((r) => r.domains.length >= 2),
    repeatedWithinDomain: records.filter((r) => r.maxPerDomain >= repeatThreshold),
  };
}
