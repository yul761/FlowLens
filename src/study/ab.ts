import fs from "node:fs";
import path from "node:path";
import { analyzeHar } from "../analyze/analyzeHar";
import { computeRiskScore } from "../analyze/risk";
import { analyzeStability } from "../analyze/stability";
import { generateReport } from "../report/generateReport";
import type { EnvironmentProfileName } from "../runner/environment";
import { runMultipleSessions } from "../runner/multiRun";
import { getScenarioConfig, type ScenarioName } from "../runner/scenario";

export type StudyAbOptions = {
  url: string;
  runs?: number;
  control?: ScenarioName;
  treatment?: ScenarioName;
  waitMs?: number;
  headful?: boolean;
  outDir?: string;
  navTimeoutMs?: number;
  environmentProfile?: EnvironmentProfileName;
  prefix?: string;
};

export type StudyAbOutput = {
  reportPath: string;
  controlReportPath: string;
  treatmentReportPath: string;
};

export async function runStudyAb(options: StudyAbOptions): Promise<StudyAbOutput> {
  const runs = Math.max(1, Math.floor(options.runs ?? 3));
  const controlName = options.control ?? "baseline";
  const treatmentName = options.treatment ?? "ad-click";

  const control = await runCase("control", controlName, options, runs);
  const treatment = await runCase("treatment", treatmentName, options, runs);

  const controlAnalysis = analyzeHar(control.primaryHar, control.pageUrl, {
    runPresenceByHash: control.stability.runPresenceByHash,
    totalRuns: control.stability.totalRuns,
  });
  const treatmentAnalysis = analyzeHar(treatment.primaryHar, treatment.pageUrl, {
    runPresenceByHash: treatment.stability.runPresenceByHash,
    totalRuns: treatment.stability.totalRuns,
  });

  const controlRisk = computeRiskScore(controlAnalysis);
  const treatmentRisk = computeRiskScore(treatmentAnalysis);

  const controlHashes = new Set(controlAnalysis.workflowIdentifiers.map((row) => row.hash));
  const treatmentHashes = new Set(treatmentAnalysis.workflowIdentifiers.map((row) => row.hash));
  const controlBridges = new Set(controlAnalysis.bridgeSignals.map((s) => `${s.hashShort}:${s.domains.join("|")}`));
  const treatmentBridges = new Set(treatmentAnalysis.bridgeSignals.map((s) => `${s.hashShort}:${s.domains.join("|")}`));

  const newHashes = [...treatmentHashes].filter((h) => !controlHashes.has(h));
  const removedHashes = [...controlHashes].filter((h) => !treatmentHashes.has(h));
  const newBridges = [...treatmentBridges].filter((b) => !controlBridges.has(b));

  const timestamp = options.prefix ?? `ab-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const reportPath = path.resolve("data/reports", `${timestamp}.md`);

  const lines: string[] = [];
  lines.push("# A/B Difference Report");
  lines.push("");
  lines.push(`- URL: ${options.url}`);
  lines.push(`- Runs per arm: ${runs}`);
  lines.push(`- Environment: ${options.environmentProfile ?? "desktop"}`);
  lines.push(`- Control: ${controlName}`);
  lines.push(`- Treatment: ${treatmentName}`);
  lines.push("");
  lines.push("## Core Deltas");
  lines.push("");
  lines.push(`- Δrisk score: **${(treatmentRisk - controlRisk).toFixed(2)}** (control=${controlRisk.toFixed(2)}, treatment=${treatmentRisk.toFixed(2)})`);
  lines.push(`- New identifier hashes in treatment: **${newHashes.length}**`);
  lines.push(`- Removed identifier hashes vs control: **${removedHashes.length}**`);
  lines.push(`- New cross-domain bridges in treatment: **${newBridges.length}**`);
  lines.push("");
  lines.push("## New Hashes (Top 20)");
  lines.push("");
  lines.push("| Hash (short) | Evidence | Keys | Domains | Occurrences |",
  );
  lines.push("|---|---:|---|---:|---:|");
  const treatmentByHash = new Map(treatmentAnalysis.workflowIdentifiers.map((row) => [row.hash, row]));
  for (const hash of newHashes.slice(0, 20)) {
    const row = treatmentByHash.get(hash);
    if (!row) continue;
    lines.push(`| ${row.hashShort} | ${row.evidenceLevel} | ${row.keys.join(", ")} | ${row.domains.length} | ${row.occurrences} |`);
  }
  if (newHashes.length === 0) {
    lines.push("| none | 0 | - | 0 | 0 |");
  }

  lines.push("");
  lines.push("## New Bridge Signals (Top 20)");
  lines.push("");
  lines.push("| Bridge | Evidence |",
  );
  lines.push("|---|---:|");
  for (const item of newBridges.slice(0, 20)) {
    lines.push(`| ${item} | 4 |`);
  }
  if (newBridges.length === 0) {
    lines.push("| none | 0 |");
  }

  lines.push("");
  lines.push("## Linked Reports");
  lines.push("");
  lines.push(`- Control report: ${control.report.markdownPath}`);
  lines.push(`- Treatment report: ${treatment.report.markdownPath}`);

  fs.writeFileSync(reportPath, lines.join("\n"), "utf8");

  return {
    reportPath,
    controlReportPath: control.report.markdownPath,
    treatmentReportPath: treatment.report.markdownPath,
  };
}

async function runCase(
  arm: "control" | "treatment",
  scenarioName: ScenarioName,
  options: StudyAbOptions,
  runs: number,
): Promise<{
  report: ReturnType<typeof generateReport>;
  stability: ReturnType<typeof analyzeStability>;
  primaryHar: string;
  pageUrl: string;
}> {
  const scenario = getScenarioConfig(scenarioName);
  const harPaths = await runMultipleSessions({
    url: options.url,
    runs,
    headful: options.headful,
    waitMs: options.waitMs ?? scenario.waitMs,
    scroll: scenario.scroll,
    interactionMode: scenario.interactionMode,
    urlParams: scenario.urlParams,
    outDir: options.outDir,
    navTimeoutMs: options.navTimeoutMs ?? 45000,
    environmentProfile: options.environmentProfile,
  });

  const stability = analyzeStability(harPaths, 0.7);
  const stamp = `${options.prefix ?? "ab"}-${arm}-${scenarioName}`;
  const pageUrl = withScenarioUrl(options.url, scenario.urlParams);
  const report = generateReport({
    harPath: harPaths[0],
    pageUrl,
    outBaseName: stamp,
    headful: options.headful,
    waitMs: options.waitMs ?? scenario.waitMs,
    scroll: scenario.scroll,
    runCount: runs,
    harPathsForStability: harPaths,
  });

  return {
    report,
    stability,
    primaryHar: harPaths[0],
    pageUrl,
  };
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
