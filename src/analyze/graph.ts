import { trackerCategory } from "./classify";
import { etld1, isThirdParty } from "./domain";
import { hostnameFromUrl, type NormalizedHarEntry } from "./har";

export function buildMermaidGraph(pageUrl: string, entries: NormalizedHarEntry[]): string {
  const pageDomain = etld1(hostnameFromUrl(pageUrl)) || "unknown-first-party";
  const counts = new Map<string, number>();

  for (const entry of entries) {
    if (!isThirdParty(pageUrl, entry.request.url)) {
      continue;
    }
    const host = hostnameFromUrl(entry.request.url);
    const domain = etld1(host);
    if (!domain) {
      continue;
    }
    counts.set(domain, (counts.get(domain) ?? 0) + 1);
  }

  const lines = ["graph LR", `  B[Browser] --> FP[${pageDomain}]`];

  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [domain, count] of sorted) {
    const category = trackerCategory(domain);
    const nodeId = `D_${sanitizeNodeId(domain)}`;
    lines.push(`  FP --> ${nodeId}[${domain} (${count})]`);
    if (category !== "unknown") {
      lines.push(`  ${nodeId}:::${category}`);
    }
  }

  lines.push("  classDef ads fill:#ffd6d6,stroke:#d00,stroke-width:1px;");
  lines.push("  classDef analytics fill:#d6f0ff,stroke:#08c,stroke-width:1px;");
  lines.push("  classDef social fill:#d6ffd8,stroke:#0a0,stroke-width:1px;");

  return lines.join("\n");
}

function sanitizeNodeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_]/g, "_");
}
