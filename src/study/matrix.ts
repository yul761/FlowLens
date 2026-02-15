import fs from "node:fs";
import path from "node:path";
import { analyzeHar } from "../analyze/analyzeHar";
import { computeRiskScore } from "../analyze/risk";
import { analyzeStability } from "../analyze/stability";
import { generateReport } from "../report/generateReport";
import { parseEnvironmentList, type EnvironmentProfileName } from "../runner/environment";
import { runMultipleSessions } from "../runner/multiRun";
import { getScenarioConfig, parseScenarioList, type ScenarioName } from "../runner/scenario";

type MatrixCase = {
  siteName: string;
  url: string;
  scenario: ScenarioName;
  environment: EnvironmentProfileName;
};

type MatrixResultRow = {
  site: string;
  url: string;
  scenario: ScenarioName;
  environment: EnvironmentProfileName;
  runs: number;
  totalRequests: number;
  thirdPartyPercent: number;
  thirdPartyDomains: number;
  adTechPaths: number;
  adTechRequests: number;
  uniqueIdentifiers: number;
  repeatedIdentifiers: number;
  crossDomainIdentifiers: number;
  persistentIdentifiers: number;
  level3: number;
  level4: number;
  level5: number;
  highValueAccepted: number;
  functionalAccepted: number;
  browserHintsFiltered: number;
  riskScore: number;
  runScoreStd: number;
  riskCiLow: number;
  riskCiHigh: number;
  reportPath: string;
  status: "ok" | "failed";
  error?: string;
};

export type StudyMatrixOptions = {
  sites?: string;
  scenarios?: string;
  envProfiles?: string;
  runs?: number;
  waitMs?: number;
  headful?: boolean;
  outDir?: string;
  reportPrefix?: string;
  retries?: number;
  navTimeoutMs?: number;
  caseTimeoutMs?: number;
};

export type StudyMatrixOutput = {
  summaryMarkdownPath: string;
  rankingCsvPath: string;
  caseReports: string[];
};

export async function runStudyMatrix(options: StudyMatrixOptions): Promise<StudyMatrixOutput> {
  const runs = Math.max(1, Math.floor(options.runs ?? 3));
  const cases = buildCases(options.sites, options.scenarios, options.envProfiles);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const reportPrefix = options.reportPrefix ?? `matrix-${timestamp}`;
  const retries = Math.max(0, Math.floor(options.retries ?? 1));
  const caseTimeoutMs = Math.max(30000, Math.floor(options.caseTimeoutMs ?? 240000));

  const rows: MatrixResultRow[] = [];
  const caseReports: string[] = [];

  for (const testCase of cases) {
    const scenario = getScenarioConfig(testCase.scenario);
    const waitMs = options.waitMs ?? scenario.waitMs;

    try {
      const harPaths = await runWithRetries(
        () =>
          withTimeout(
            runMultipleSessions({
              url: testCase.url,
              runs,
              headful: options.headful,
              waitMs,
              scroll: scenario.scroll,
              interactionMode: scenario.interactionMode,
              urlParams: scenario.urlParams,
              outDir: options.outDir,
              navTimeoutMs: options.navTimeoutMs ?? 45000,
              environmentProfile: testCase.environment,
            }),
            caseTimeoutMs,
            `Case timeout for ${testCase.siteName}/${testCase.scenario}/${testCase.environment}`,
          ),
        retries,
      );

      const stability = analyzeStability(harPaths, 0.7);
      const primaryHar = harPaths[0];
      const reportBase = `${reportPrefix}-${slug(testCase.siteName)}-${testCase.scenario}-${testCase.environment}`;
      const report = generateReport({
        harPath: primaryHar,
        pageUrl: withScenarioUrl(testCase.url, scenario.urlParams),
        outBaseName: reportBase,
        headful: options.headful,
        waitMs,
        scroll: scenario.scroll,
        runCount: runs,
        harPathsForStability: harPaths,
      });
      caseReports.push(report.markdownPath);

      const analysis = analyzeHar(primaryHar, withScenarioUrl(testCase.url, scenario.urlParams), {
        runPresenceByHash: stability.runPresenceByHash,
        totalRuns: stability.totalRuns,
      });

      const adTechRows = analysis.topDomains.filter((d) => d.thirdParty && d.category !== "unknown");
      const adTechRequests = adTechRows.reduce((sum, d) => sum + d.requestCount, 0);

      const runScores = harPaths.map((har) => {
        const perRun = analyzeHar(har, withScenarioUrl(testCase.url, scenario.urlParams));
        return computeRiskScore(perRun);
      });
      const risk = computeRiskScore(analysis);
      const ci = bootstrapMeanCI(runScores);

      rows.push({
        site: testCase.siteName,
        url: testCase.url,
        scenario: testCase.scenario,
        environment: testCase.environment,
        runs,
        totalRequests: analysis.totalRequests,
        thirdPartyPercent: analysis.thirdPartyPercent,
        thirdPartyDomains: analysis.domainLevelEvidence.length,
        adTechPaths: adTechRows.length,
        adTechRequests,
        uniqueIdentifiers: analysis.workflowSummary.uniqueIdentifierCount,
        repeatedIdentifiers: analysis.workflowSummary.repeatedIdentifierCount,
        crossDomainIdentifiers: analysis.workflowSummary.crossDomainIdentifierCount,
        persistentIdentifiers: analysis.workflowSummary.persistentIdentifierCount,
        level3: analysis.evidenceSummary["3"],
        level4: analysis.evidenceSummary["4"],
        level5: analysis.evidenceSummary["5"],
        highValueAccepted: analysis.qualitySignals.acceptedHighValue,
        functionalAccepted: analysis.qualitySignals.acceptedFunctional,
        browserHintsFiltered: analysis.qualitySignals.filteredBrowserHint,
        riskScore: risk,
        runScoreStd: stdDev(runScores),
        riskCiLow: ci.low,
        riskCiHigh: ci.high,
        reportPath: report.markdownPath,
        status: "ok",
      });
    } catch (error) {
      rows.push({
        site: testCase.siteName,
        url: testCase.url,
        scenario: testCase.scenario,
        environment: testCase.environment,
        runs,
        totalRequests: 0,
        thirdPartyPercent: 0,
        thirdPartyDomains: 0,
        adTechPaths: 0,
        adTechRequests: 0,
        uniqueIdentifiers: 0,
        repeatedIdentifiers: 0,
        crossDomainIdentifiers: 0,
        persistentIdentifiers: 0,
        level3: 0,
        level4: 0,
        level5: 0,
        highValueAccepted: 0,
        functionalAccepted: 0,
        browserHintsFiltered: 0,
        riskScore: 0,
        runScoreStd: 0,
        riskCiLow: 0,
        riskCiHigh: 0,
        reportPath: "",
        status: "failed",
        error: (error as Error).message,
      });
    }
  }

  rows.sort((a, b) => b.riskScore - a.riskScore || b.crossDomainIdentifiers - a.crossDomainIdentifiers);

  const summaryMarkdownPath = path.resolve("data/reports", `${reportPrefix}-summary.md`);
  const rankingCsvPath = path.resolve("data/reports", `${reportPrefix}-ranking.csv`);
  fs.writeFileSync(summaryMarkdownPath, buildSummaryMarkdown(rows), "utf8");
  fs.writeFileSync(rankingCsvPath, buildRankingCsv(rows), "utf8");

  return {
    summaryMarkdownPath,
    rankingCsvPath,
    caseReports,
  };
}

function buildCases(sitesInput: string | undefined, scenariosInput: string | undefined, envInput: string | undefined): MatrixCase[] {
  const sites = parseSites(sitesInput);
  const scenarios = parseScenarioList(scenariosInput);
  const environments = parseEnvironmentList(envInput);
  const out: MatrixCase[] = [];

  for (const site of sites) {
    for (const scenario of scenarios) {
      for (const environment of environments) {
        out.push({
          siteName: site.name,
          url: site.url,
          scenario,
          environment,
        });
      }
    }
  }

  return out;
}

function parseSites(input: string | undefined): Array<{ name: string; url: string }> {
  if (!input) {
    return [
      { name: "google", url: "https://www.google.com" },
      { name: "youtube", url: "https://www.youtube.com" },
      { name: "wikipedia", url: "https://www.wikipedia.org" },
      { name: "amazon", url: "https://www.amazon.com" },
      { name: "facebook", url: "https://www.facebook.com" },
      { name: "instagram", url: "https://www.instagram.com" },
      { name: "x", url: "https://x.com" },
      { name: "reddit", url: "https://www.reddit.com" },
      { name: "linkedin", url: "https://www.linkedin.com" },
      { name: "apple", url: "https://www.apple.com" },
      { name: "imdb", url: "https://www.imdb.com" },
      { name: "nytimes", url: "https://www.nytimes.com" },
      { name: "guardian", url: "https://www.theguardian.com" },
      { name: "bestbuy", url: "https://www.bestbuy.com" },
      { name: "aliexpress", url: "https://www.aliexpress.com" },
    ];
  }

  return input
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .map((url) => ({
      name: slug(hostname(url) || url),
      url,
    }));
}

function buildSummaryMarkdown(rows: MatrixResultRow[]): string {
  const lines: string[] = [];
  lines.push("# Study Matrix Summary");
  lines.push("");
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push("");
  lines.push("## Ranking (Risk Score)");
  lines.push("");
  lines.push(
    "| Site | Scenario | Env | Risk Score | Risk 95% CI | Third-party % | 3P Domains | Ad-Tech Paths | L3 | L4 | L5 | High-Value | Functional | Run Std | Report | Status |",
  );
  lines.push("|---|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|");
  for (const row of rows) {
    lines.push(
      `| ${row.site} | ${row.scenario} | ${row.environment} | ${row.riskScore.toFixed(2)} | [${row.riskCiLow.toFixed(2)}, ${row.riskCiHigh.toFixed(2)}] | ${row.thirdPartyPercent.toFixed(2)}% | ${row.thirdPartyDomains} | ${row.adTechPaths} | ${row.level3} | ${row.level4} | ${row.level5} | ${row.highValueAccepted} | ${row.functionalAccepted} | ${row.runScoreStd.toFixed(2)} | ${row.status === "ok" ? path.basename(row.reportPath) : `FAILED: ${truncate(row.error ?? "unknown")}`} | ${row.status} |`,
    );
  }
  lines.push("");
  lines.push("## Method Notes");
  lines.push("");
  lines.push("- Risk score combines third-party exposure, ad-tech path density, and identifier evidence levels.");
  lines.push("- Risk 95% CI is bootstrapped from run-level risk means per case.");
  lines.push("- High-value vs functional tiers are key-based weighting layers to reduce false interpretation.");
  lines.push("- Cross-domain reuse indicates linkage capability, not guaranteed ad identity matching.");
  lines.push("- Failed cases do not stop the full matrix and are explicitly marked.");
  return lines.join("\n");
}

function buildRankingCsv(rows: MatrixResultRow[]): string {
  const header = [
    "site",
    "url",
    "scenario",
    "environment",
    "runs",
    "total_requests",
    "third_party_percent",
    "third_party_domains",
    "ad_tech_paths",
    "ad_tech_requests",
    "unique_identifiers",
    "repeated_identifiers",
    "cross_domain_identifiers",
    "persistent_identifiers",
    "level3",
    "level4",
    "level5",
    "high_value_accepted",
    "functional_accepted",
    "browser_hints_filtered",
    "risk_score",
    "risk_ci_low",
    "risk_ci_high",
    "run_score_std",
    "report_path",
    "status",
    "error",
  ];

  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.site,
        row.url,
        row.scenario,
        row.environment,
        row.runs,
        row.totalRequests,
        row.thirdPartyPercent.toFixed(4),
        row.thirdPartyDomains,
        row.adTechPaths,
        row.adTechRequests,
        row.uniqueIdentifiers,
        row.repeatedIdentifiers,
        row.crossDomainIdentifiers,
        row.persistentIdentifiers,
        row.level3,
        row.level4,
        row.level5,
        row.highValueAccepted,
        row.functionalAccepted,
        row.browserHintsFiltered,
        row.riskScore.toFixed(4),
        row.riskCiLow.toFixed(4),
        row.riskCiHigh.toFixed(4),
        row.runScoreStd.toFixed(4),
        row.reportPath,
        row.status,
        row.error ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }

  return lines.join("\n");
}

function csvCell(value: string | number): string {
  const s = String(value);
  if (s.includes(",") || s.includes("\"") || s.includes("\n")) {
    return `"${s.replace(/\"/g, '""')}"`;
  }
  return s;
}

function stdDev(values: number[]): number {
  if (values.length <= 1) {
    return 0;
  }
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Number(Math.sqrt(variance).toFixed(4));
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

function hostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "site";
}

async function runWithRetries<T>(fn: () => Promise<T>, retries: number): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function truncate(value: string, max = 80): string {
  return value.length <= max ? value : `${value.slice(0, max - 3)}...`;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function bootstrapMeanCI(values: number[], rounds = 500): { low: number; high: number } {
  if (values.length === 0) {
    return { low: 0, high: 0 };
  }
  if (values.length === 1) {
    return { low: values[0], high: values[0] };
  }

  const means: number[] = [];
  for (let r = 0; r < rounds; r += 1) {
    let sum = 0;
    for (let i = 0; i < values.length; i += 1) {
      const pick = values[Math.floor(Math.random() * values.length)];
      sum += pick;
    }
    means.push(sum / values.length);
  }

  means.sort((a, b) => a - b);
  const low = means[Math.floor(rounds * 0.025)] ?? means[0];
  const high = means[Math.floor(rounds * 0.975)] ?? means[means.length - 1];
  return { low: Number(low.toFixed(4)), high: Number(high.toFixed(4)) };
}
