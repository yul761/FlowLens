import fs from "node:fs";
import path from "node:path";
import { analyzeHar } from "../analyze/analyzeHar";
import { buildMermaidGraph } from "../analyze/graph";
import { getEntries, inferPageUrlFromEntries, loadHar } from "../analyze/har";
import { analyzeStability, type StabilityRow } from "../analyze/stability";
import { buildMarkdownReport, type ExperimentMeta } from "./templates";

export type GenerateReportOptions = {
  harPath: string;
  pageUrl?: string;
  outBaseName?: string;
  headful?: boolean;
  waitMs?: number;
  scroll?: boolean;
  runCount?: number;
  harPathsForStability?: string[];
};

export type GeneratedReportPaths = {
  markdownPath: string;
  mermaidPath: string;
};

export function generateReport(options: GenerateReportOptions): GeneratedReportPaths {
  const har = loadHar(options.harPath);
  const entries = getEntries(har);
  const resolvedPageUrl = options.pageUrl || inferPageUrlFromEntries(entries);
  if (!resolvedPageUrl) {
    throw new Error("Unable to infer page URL from HAR. Pass --url explicitly.");
  }

  const stabilityInput = options.harPathsForStability && options.harPathsForStability.length > 1
    ? options.harPathsForStability
    : [options.harPath];

  const stability = analyzeStability(stabilityInput, 0.7);
  const stabilityRows: StabilityRow[] = stability.totalRuns > 1 ? stability.rows : [];

  const analysis = analyzeHar(options.harPath, resolvedPageUrl, {
    runPresenceByHash: stability.runPresenceByHash,
    totalRuns: stability.totalRuns,
  });

  const timestamp = options.outBaseName ?? new Date().toISOString().replace(/[:.]/g, "-");
  const reportDir = path.resolve("data/reports");
  fs.mkdirSync(reportDir, { recursive: true });

  const markdownPath = path.join(reportDir, `${timestamp}.md`);
  const mermaidPath = path.join(reportDir, `${timestamp}.mmd`);

  const mermaid = buildMermaidGraph(resolvedPageUrl, entries);
  const meta: ExperimentMeta = {
    url: resolvedPageUrl,
    timestamp,
    runs: options.runCount ?? stability.totalRuns,
    headful: Boolean(options.headful),
    waitMs: options.waitMs ?? 5000,
    scroll: Boolean(options.scroll),
    harPath: path.resolve(options.harPath),
  };

  const markdown = buildMarkdownReport({
    meta,
    analysis,
    mermaid,
    stabilityRows,
  });

  fs.writeFileSync(markdownPath, markdown, "utf8");
  fs.writeFileSync(mermaidPath, mermaid, "utf8");

  return {
    markdownPath,
    mermaidPath,
  };
}

function parseArgs(argv: string[]): GenerateReportOptions {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = "true";
    }
  }

  if (!out.har) {
    throw new Error("Usage: ts-node src/report/generateReport.ts --har <path> [--url <url>]");
  }

  const runCount = out.runs ? Number(out.runs) : undefined;
  return {
    harPath: out.har,
    pageUrl: out.url,
    outBaseName: out.out,
    headful: out.headful === "true",
    waitMs: out.waitMs ? Number(out.waitMs) : 5000,
    scroll: out.scroll === "true",
    runCount: Number.isFinite(runCount) ? runCount : undefined,
  };
}

if (require.main === module) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const paths = generateReport(args);
    process.stdout.write(`Report: ${paths.markdownPath}\nMermaid: ${paths.mermaidPath}\n`);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exit(1);
  }
}
