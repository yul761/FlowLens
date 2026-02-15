import path from "node:path";
import { analyzeHar } from "./analyze/analyzeHar";
import { diffIdentifierRuns } from "./analyze/diff";
import { getEntries, inferPageUrlFromEntries, loadHar } from "./analyze/har";
import { extractIdentifierHits } from "./analyze/identifiers";
import { analyzeStability } from "./analyze/stability";
import { generateReport } from "./report/generateReport";
import { runMultipleSessions } from "./runner/multiRun";
import { recordHar } from "./runner/recordHar";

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

    const harPaths = await runMultipleSessions({
      url: parsed.flags.url,
      runs,
      headful: flagBool(parsed.flags.headful),
      waitMs: flagNum(parsed.flags.waitMs, 5000),
      scroll: flagBool(parsed.flags.scroll),
      outDir: parsed.flags.outDir,
    });

    const stability = analyzeStability(harPaths, 0.7);
    const reportTimestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const report = generateReport({
      harPath: harPaths[0],
      pageUrl: parsed.flags.url,
      outBaseName: reportTimestamp,
      headful: flagBool(parsed.flags.headful),
      waitMs: flagNum(parsed.flags.waitMs, 5000),
      scroll: flagBool(parsed.flags.scroll),
      runCount: runs,
      harPathsForStability: harPaths,
    });

    process.stdout.write(`HAR files:\n${harPaths.map((p) => `- ${p}`).join("\n")}\n`);
    process.stdout.write(`Stability rows: ${stability.rows.length}\n`);
    process.stdout.write(`Report: ${report.markdownPath}\nMermaid: ${report.mermaidPath}\n`);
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
  process.stdout.write(`  multi-run --url <url> --runs 3 [--headful] [--waitMs 5000] [--scroll]\n`);
  process.stdout.write(`  analyze --har <path> [--url <url>]\n`);
  process.stdout.write(`  report --har <path> [--url <url>]\n`);
  process.stdout.write(`  study --url <url> --runs 3 [--headful] [--waitMs 5000] [--scroll]\n`);
  process.stdout.write(`  diff --harA <path> --harB <path> [--threshold 0.7]\n`);
}

main().catch((error) => {
  process.stderr.write(`${(error as Error).message}\n`);
  process.exit(1);
});
