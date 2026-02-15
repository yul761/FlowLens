import fs from "node:fs";
import path from "node:path";
import { analyzeHar } from "../analyze/analyzeHar";
import { computeRiskScore } from "../analyze/risk";
import { analyzeStability } from "../analyze/stability";
import { generateReport } from "../report/generateReport";
import type { EnvironmentProfileName } from "../runner/environment";
import { runMultipleSessions } from "../runner/multiRun";

export type FunnelStage = "landing" | "search" | "click" | "dwell" | "return";

export type StudyFunnelOptions = {
  url: string;
  runs?: number;
  query?: string;
  headful?: boolean;
  navTimeoutMs?: number;
  environmentProfile?: EnvironmentProfileName;
  prefix?: string;
};

export type StudyFunnelOutput = {
  summaryPath: string;
  stageReports: string[];
};

export async function runStudyFunnel(options: StudyFunnelOptions): Promise<StudyFunnelOutput> {
  const runs = Math.max(1, Math.floor(options.runs ?? 3));
  const query = options.query ?? "headphones";
  const stages = buildStages(options.url, query);

  const stamp = options.prefix ?? `funnel-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const stageRows: Array<{
    stage: FunnelStage;
    risk: number;
    thirdParty: number;
    crossDomain: number;
    reportPath: string;
  }> = [];
  const stageReports: string[] = [];

  for (const stage of stages) {
    const harPaths = await runMultipleSessions({
      url: stage.url,
      runs,
      waitMs: stage.waitMs,
      scroll: stage.scroll,
      interactionMode: stage.interactionMode,
      navTimeoutMs: options.navTimeoutMs ?? 45000,
      headful: options.headful,
      environmentProfile: options.environmentProfile,
    });

    const stability = analyzeStability(harPaths, 0.7);
    const reportBase = `${stamp}-${stage.name}`;
    const report = generateReport({
      harPath: harPaths[0],
      pageUrl: stage.url,
      outBaseName: reportBase,
      runCount: runs,
      waitMs: stage.waitMs,
      scroll: stage.scroll,
      headful: options.headful,
      harPathsForStability: harPaths,
    });
    stageReports.push(report.markdownPath);

    const analysis = analyzeHar(harPaths[0], stage.url, {
      runPresenceByHash: stability.runPresenceByHash,
      totalRuns: stability.totalRuns,
    });

    stageRows.push({
      stage: stage.name,
      risk: computeRiskScore(analysis),
      thirdParty: analysis.thirdPartyPercent,
      crossDomain: analysis.workflowSummary.crossDomainIdentifierCount,
      reportPath: report.markdownPath,
    });
  }

  const summaryPath = path.resolve("data/reports", `${stamp}-summary.md`);
  const lines: string[] = [];
  lines.push("# Funnel Study Summary");
  lines.push("");
  lines.push(`- URL: ${options.url}`);
  lines.push(`- Runs per stage: ${runs}`);
  lines.push(`- Environment: ${options.environmentProfile ?? "desktop"}`);
  lines.push("");
  lines.push("## Stage Metrics");
  lines.push("");
  lines.push("| Stage | Risk | Third-party % | Cross-domain IDs | ΔRisk vs Previous | Report |");
  lines.push("|---|---:|---:|---:|---:|---|");
  for (let i = 0; i < stageRows.length; i += 1) {
    const row = stageRows[i];
    const prev = i > 0 ? stageRows[i - 1] : undefined;
    const delta = prev ? row.risk - prev.risk : 0;
    lines.push(`| ${row.stage} | ${row.risk.toFixed(2)} | ${row.thirdParty.toFixed(2)}% | ${row.crossDomain} | ${delta.toFixed(2)} | ${path.basename(row.reportPath)} |`);
  }

  fs.writeFileSync(summaryPath, lines.join("\n"), "utf8");
  return { summaryPath, stageReports };
}

function buildStages(baseUrl: string, query: string): Array<{
  name: FunnelStage;
  url: string;
  waitMs: number;
  scroll: boolean;
  interactionMode: "none" | "basic" | "engaged";
}> {
  const encoded = encodeURIComponent(query);
  return [
    { name: "landing", url: baseUrl, waitMs: 6000, scroll: false, interactionMode: "none" },
    { name: "search", url: withSearch(baseUrl, encoded), waitMs: 7000, scroll: true, interactionMode: "none" },
    { name: "click", url: withSearch(baseUrl, encoded), waitMs: 8000, scroll: true, interactionMode: "basic" },
    { name: "dwell", url: withSearch(baseUrl, encoded), waitMs: 12000, scroll: true, interactionMode: "engaged" },
    { name: "return", url: baseUrl, waitMs: 6000, scroll: false, interactionMode: "none" },
  ];
}

function withSearch(baseUrl: string, encodedQuery: string): string {
  const u = new URL(baseUrl);
  if (u.hostname.includes("amazon")) {
    u.pathname = "/s";
    u.searchParams.set("k", decodeURIComponent(encodedQuery));
    return u.toString();
  }
  u.searchParams.set("q", decodeURIComponent(encodedQuery));
  return u.toString();
}
