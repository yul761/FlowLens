import path from "node:path";
import { analyzeHar } from "./analyze/analyzeHar";
import { diffIdentifierRuns } from "./analyze/diff";
import { getEntries, inferPageUrlFromEntries, loadHar } from "./analyze/har";
import { extractIdentifierHits } from "./analyze/identifiers";
import { analyzeStability } from "./analyze/stability";
import { generateReport } from "./report/generateReport";
import { runMultipleSessions } from "./runner/multiRun";
import { recordHar } from "./runner/recordHar";
import { getScenarioConfig, type ScenarioName } from "./runner/scenario";
import { runStudyMatrix } from "./study/matrix";

type ParsedArgs = { command?: string; flags: Record<string, string> };

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));
  const command = parsed.command;

  if (!command) {
    printHelp();
    process.exit(1);
    return;
  }

  if (command === "record") {
    ensure(parsed.flags.url, "Missing --url for record command.");
    const harPath = await recordHar({
      url: parsed.flags.url,
      out: parsed.flags.out,
      headful: flagBool(parsed.flags.headful),
      waitMs: flagNum(parsed.flags.waitMs, 5000),
      scroll: flagBool(parsed.flags.scroll),
      navTimeoutMs: flagNum(parsed.flags.navTimeoutMs, 45000),
    });
    process.stdout.write(`${harPath}\n`);
    return;
  }

  if (command === "multi-run") {
    ensure(parsed.flags.url, "Missing --url for multi-run command.");
    const runs = Math.max(1, Math.floor(flagNum(parsed.flags.runs, 3)));

    const harPaths = await runMultipleSessions({
      url: parsed.flags.url,
      runs,
      headful: flagBool(parsed.flags.headful),
      waitMs: flagNum(parsed.flags.waitMs, 5000),
      scroll: flagBool(parsed.flags.scroll),
      outDir: parsed.flags.outDir,
      navTimeoutMs: flagNum(parsed.flags.navTimeoutMs, 45000),
    });

    process.stdout.write(`${JSON.stringify({ runs, harPaths }, null, 2)}\n`);
    return;
  }

  if (command === "analyze") {
    ensure(parsed.flags.har, "Missing --har for analyze command.");
    const inferredUrl = parsed.flags.url || inferPageUrlFromEntries(getEntries(loadHar(parsed.flags.har)));
    const result = analyzeHar(parsed.flags.har, inferredUrl);
    process.stdout.write(
      `${JSON.stringify(
        {
          pageUrl: result.pageUrl,
          totalRequests: result.totalRequests,
          firstPartyRequests: result.firstPartyRequests,
          thirdPartyRequests: result.thirdPartyRequests,
          thirdPartyPercent: Number(result.thirdPartyPercent.toFixed(2)),
          domainLevelEvidence: result.evidenceSummary["1"],
          identifierCandidates: result.identifierHits.length,
          evidenceSummary: result.evidenceSummary,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === "report") {
    ensure(parsed.flags.har, "Missing --har for report command.");
    const outBase = parsed.flags.out ? path.basename(parsed.flags.out, path.extname(parsed.flags.out)) : undefined;
    const report = generateReport({
      harPath: parsed.flags.har,
      pageUrl: parsed.flags.url,
      outBaseName: outBase,
      headful: flagBool(parsed.flags.headful),
      waitMs: flagNum(parsed.flags.waitMs, 5000),
      scroll: flagBool(parsed.flags.scroll),
      runCount: parsed.flags.runs ? Math.max(1, Math.floor(flagNum(parsed.flags.runs, 1))) : undefined,
    });

    process.stdout.write(`Report: ${report.markdownPath}\nMermaid: ${report.mermaidPath}\n`);
    return;
  }

  if (command === "diff") {
    ensure(parsed.flags.harA, "Missing --harA for diff command.");
    ensure(parsed.flags.harB, "Missing --harB for diff command.");

    const threshold = flagNum(parsed.flags.threshold, 0.7);
    const runAHits = extractIdentifierHits(getEntries(loadHar(parsed.flags.harA)));
    const runBHits = extractIdentifierHits(getEntries(loadHar(parsed.flags.harB)));

    const diff = diffIdentifierRuns(runAHits, runBHits, threshold);

    process.stdout.write(`# Diff Summary\n`);
    process.stdout.write(`- threshold: ${diff.threshold}\n`);
    process.stdout.write(`- persisted: ${diff.persisted.length}\n`);
    process.stdout.write(`- runA-only: ${diff.runAOnly.length}\n`);
    process.stdout.write(`- runB-only: ${diff.runBOnly.length}\n\n`);

    process.stdout.write(`Top persisted hashes:\n`);
    for (const item of diff.persisted.slice(0, 10)) {
      process.stdout.write(
        `- ${item.hash.slice(0, 16)}... (countA=${item.countA}, countB=${item.countB}, total=${item.total})\n`,
      );
    }
    return;
  }

  if (command === "study") {
    ensure(parsed.flags.url, "Missing --url for study command.");
    const runs = Math.max(1, Math.floor(flagNum(parsed.flags.runs, 3)));
    const scenarioName = parseScenario(parsed.flags.scenario);
    const scenario = getScenarioConfig(scenarioName);

    const harPaths = await runMultipleSessions({
      url: parsed.flags.url,
      runs,
      headful: flagBool(parsed.flags.headful),
      waitMs: parsed.flags.waitMs ? flagNum(parsed.flags.waitMs, scenario.waitMs) : scenario.waitMs,
      scroll: parsed.flags.scroll ? flagBool(parsed.flags.scroll) : scenario.scroll,
      interactionMode: scenario.interactionMode,
      urlParams: scenario.urlParams,
      outDir: parsed.flags.outDir,
      navTimeoutMs: flagNum(parsed.flags.navTimeoutMs, 45000),
    });

    const stability = analyzeStability(harPaths, 0.7);
    const reportTimestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const report = generateReport({
      harPath: harPaths[0],
      pageUrl: withScenarioUrl(parsed.flags.url, scenario.urlParams),
      outBaseName: reportTimestamp,
      headful: flagBool(parsed.flags.headful),
      waitMs: parsed.flags.waitMs ? flagNum(parsed.flags.waitMs, scenario.waitMs) : scenario.waitMs,
      scroll: parsed.flags.scroll ? flagBool(parsed.flags.scroll) : scenario.scroll,
      runCount: runs,
      harPathsForStability: harPaths,
    });

    process.stdout.write(`HAR files:\n${harPaths.map((p) => `- ${p}`).join("\n")}\n`);
    process.stdout.write(`Scenario: ${scenarioName}\n`);
    process.stdout.write(`Stability rows: ${stability.rows.length}\n`);
    process.stdout.write(`Report: ${report.markdownPath}\nMermaid: ${report.mermaidPath}\n`);
    return;
  }

  if (command === "study-matrix") {
    const output = await runStudyMatrix({
      sites: parsed.flags.sites,
      scenarios: parsed.flags.scenarios,
      runs: Math.max(1, Math.floor(flagNum(parsed.flags.runs, 3))),
      waitMs: parsed.flags.waitMs ? flagNum(parsed.flags.waitMs, 5000) : undefined,
      headful: flagBool(parsed.flags.headful),
      outDir: parsed.flags.outDir,
      reportPrefix: parsed.flags.prefix,
      retries: Math.max(0, Math.floor(flagNum(parsed.flags.retries, 1))),
      navTimeoutMs: flagNum(parsed.flags.navTimeoutMs, 45000),
      caseTimeoutMs: flagNum(parsed.flags.caseTimeoutMs, 240000),
    });

    process.stdout.write(`Summary: ${output.summaryMarkdownPath}\n`);
    process.stdout.write(`Ranking CSV: ${output.rankingCsvPath}\n`);
    process.stdout.write(`Case reports:\n${output.caseReports.map((p) => `- ${p}`).join("\n")}\n`);
    return;
  }

  printHelp();
  process.exit(1);
}

function parseArgs(argv: string[]): ParsedArgs {
  const command = argv[0];
  const flags: Record<string, string> = {};

  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = "true";
    }
  }

  return { command, flags };
}

function ensure(value: string | undefined, message: string): asserts value is string {
  if (!value) {
    throw new Error(message);
  }
}

function flagBool(value: string | undefined): boolean {
  return value === "true";
}

function flagNum(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function printHelp(): void {
  process.stdout.write(`FlowLens CLI\n\n`);
  process.stdout.write(`Commands:\n`);
  process.stdout.write(`  record --url <url> [--out <path>] [--headful] [--waitMs 5000] [--scroll]\n`);
  process.stdout.write(
    `  multi-run --url <url> --runs 3 [--headful] [--waitMs 5000] [--scroll] [--navTimeoutMs 45000]\n`,
  );
  process.stdout.write(`  analyze --har <path> [--url <url>]\n`);
  process.stdout.write(`  report --har <path> [--url <url>]\n`);
  process.stdout.write(
    `  study --url <url> --runs 3 [--scenario baseline|engaged|ad-click] [--headful] [--waitMs 5000] [--scroll] [--navTimeoutMs 45000]\n`,
  );
  process.stdout.write(
    `  study-matrix [--sites <url1,url2>] [--scenarios baseline,engaged,ad-click] [--runs 3] [--retries 1] [--navTimeoutMs 45000] [--caseTimeoutMs 240000] [--prefix matrix-exp]\n`,
  );
  process.stdout.write(`  diff --harA <path> --harB <path> [--threshold 0.7]\n`);
}

function parseScenario(value: string | undefined): ScenarioName {
  if (value === "engaged" || value === "ad-click") {
    return value;
  }
  return "baseline";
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

main().catch((error) => {
  process.stderr.write(`${(error as Error).message}\n`);
  process.exit(1);
});
