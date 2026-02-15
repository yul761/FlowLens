import path from "node:path";
import { recordHar, type RecordHarOptions } from "./recordHar";
import type { EnvironmentProfileName } from "./environment";

export type MultiRunOptions = {
  url: string;
  runs: number;
  outDir?: string;
  headful?: boolean;
  waitMs?: number;
  scroll?: boolean;
  urlParams?: Record<string, string>;
  interactionMode?: "none" | "basic" | "engaged";
  navTimeoutMs?: number;
  environmentProfile?: EnvironmentProfileName;
};

export async function runMultipleSessions(options: MultiRunOptions): Promise<string[]> {
  const runs = Number.isFinite(options.runs) ? Math.max(1, Math.floor(options.runs)) : 1;
  const baseTimestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = options.outDir ?? "data/runs";
  const paths: string[] = [];

  for (let i = 0; i < runs; i += 1) {
    const out = path.resolve(outDir, `${baseTimestamp}-run${i + 1}.har`);
    const runOptions: RecordHarOptions = {
      url: options.url,
      out,
      headful: options.headful,
      waitMs: options.waitMs,
      scroll: options.scroll,
      urlParams: options.urlParams,
      interactionMode: options.interactionMode,
      navTimeoutMs: options.navTimeoutMs,
      environmentProfile: options.environmentProfile,
    };

    const recordedPath = await recordHar(runOptions);
    paths.push(recordedPath);
  }

  return paths;
}
