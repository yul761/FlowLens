import fs from "node:fs";
import path from "node:path";
import { analyzeHar } from "../analyze/analyzeHar";
import { computeRiskScore } from "../analyze/risk";
import { analyzeStability } from "../analyze/stability";
import { generateReport } from "../report/generateReport";
import type { EnvironmentProfileName } from "../runner/environment";
import { runMultipleSessions } from "../runner/multiRun";
import { getScenarioConfig, type ScenarioName } from "../runner/scenario";

export type StudyLongitudinalOptions = {
  url: string;
  runs?: number;
  samples?: number;
  days?: number;
  intervalMs?: number;
  scenario?: ScenarioName;
  headful?: boolean;
  navTimeoutMs?: number;
  environmentProfile?: EnvironmentProfileName;
  prefix?: string;
};

export type StudyLongitudinalOutput = {
  summaryPath: string;
  sampleReports: string[];
};

export async function runStudyLongitudinal(options: StudyLongitudinalOptions): Promise<StudyLongitudinalOutput> {
  const scenarioName = options.scenario ?? "engaged";
  const scenario = getScenarioConfig(scenarioName);
  const runs = Math.max(1, Math.floor(options.runs ?? 3));
  const samples = Math.max(1, Math.floor(options.samples ?? options.days ?? 7));
  const intervalMs = Math.max(0, Math.floor(options.intervalMs ?? 0));

  const stampBase = options.prefix ?? `longitudinal-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const sampleRows: Array<{
    sample: number;
    timestamp: string;
    risk: number;
    level5: number;
    crossDomain: number;
    bridgeKeys: string[];
    reportPath: string;
  }> = [];
  const sampleReports: string[] = [];

  for (let i = 0; i < samples; i += 1) {
    const sampleStamp = `${stampBase}-sample${i + 1}`;
    const harPaths = await runMultipleSessions({
      url: options.url,
      runs,
      waitMs: scenario.waitMs,
      scroll: scenario.scroll,
      interactionMode: scenario.interactionMode,
      urlParams: scenario.urlParams,
      navTimeoutMs: options.navTimeoutMs ?? 45000,
      headful: options.headful,
      environmentProfile: options.environmentProfile,
    });

    const stability = analyzeStability(harPaths, 0.7);
    const pageUrl = withScenarioUrl(options.url, scenario.urlParams);
    const report = generateReport({
      harPath: harPaths[0],
      pageUrl,
      outBaseName: sampleStamp,
      runCount: runs,
      waitMs: scenario.waitMs,
      scroll: scenario.scroll,
      headful: options.headful,
      harPathsForStability: harPaths,
    });
    sampleReports.push(report.markdownPath);

    const analysis = analyzeHar(harPaths[0], pageUrl, {
      runPresenceByHash: stability.runPresenceByHash,
      totalRuns: stability.totalRuns,
    });

    sampleRows.push({
      sample: i + 1,
      timestamp: new Date().toISOString(),
      risk: computeRiskScore(analysis),
      level5: analysis.evidenceSummary["5"],
      crossDomain: analysis.workflowSummary.crossDomainIdentifierCount,
      bridgeKeys: analysis.bridgeSignals.flatMap((s) => s.keys).slice(0, 5),
      reportPath: report.markdownPath,
    });

    if (intervalMs > 0 && i < samples - 1) {
      await sleep(intervalMs);
    }
  }

  const bridgePresence = new Map<string, number>();
  for (const row of sampleRows) {
    const uniq = new Set(row.bridgeKeys);
    for (const k of uniq) {
      bridgePresence.set(k, (bridgePresence.get(k) ?? 0) + 1);
    }
  }

  const stableBridges = [...bridgePresence.entries()]
    .map(([key, count]) => ({ key, count, rate: count / sampleRows.length }))
    .sort((a, b) => b.rate - a.rate);

  const summaryPath = path.resolve("data/reports", `${stampBase}-summary.md`);
  const lines: string[] = [];
  lines.push("# Longitudinal Study Summary");
  lines.push("");
  lines.push(`- URL: ${options.url}`);
  lines.push(`- Scenario: ${scenarioName}`);
  lines.push(`- Samples: ${samples}`);
  lines.push(`- Runs per sample: ${runs}`);
  lines.push(`- Environment: ${options.environmentProfile ?? "desktop"}`);
  lines.push("");
  lines.push("## Sample Metrics");
  lines.push("");
  lines.push("| Sample | Risk | Level5 | Cross-domain IDs | Report |");
  lines.push("|---|---:|---:|---:|---|");
  for (const row of sampleRows) {
    lines.push(`| ${row.sample} | ${row.risk.toFixed(2)} | ${row.level5} | ${row.crossDomain} | ${path.basename(row.reportPath)} |`);
  }
  lines.push("");
  lines.push("## Bridge Key Stability");
  lines.push("");
  lines.push("| Bridge Key | Presence Count | Stability Rate |",
  );
  lines.push("|---|---:|---:|");
  for (const item of stableBridges.slice(0, 20)) {
    lines.push(`| ${item.key} | ${item.count} | ${(item.rate * 100).toFixed(1)}% |`);
  }
  if (stableBridges.length === 0) {
    lines.push("| none | 0 | 0.0% |");
  }

  fs.writeFileSync(summaryPath, lines.join("\n"), "utf8");
  return { summaryPath, sampleReports };
}

function withScenarioUrl(url: string, params: Record<string, string> | undefined): string {
  if (!params || Object.keys(params).length === 0) {
    return url;
  }
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    u.searchParams.set(k, v);
  }
  return u.toString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
