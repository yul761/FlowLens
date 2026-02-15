import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

export type RecordHarOptions = {
  url: string;
  out?: string;
  headful?: boolean;
  waitMs?: number;
  scroll?: boolean;
};

export async function recordHar(opts: RecordHarOptions): Promise<string> {
  if (!opts.url) {
    throw new Error("Missing --url.");
  }

  const waitMs = Number.isFinite(opts.waitMs) ? Number(opts.waitMs) : 5000;
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const harPath = path.resolve(opts.out ?? `data/runs/${timestamp}.har`);
  fs.mkdirSync(path.dirname(harPath), { recursive: true });

  const browser = await chromium.launch({ headless: !opts.headful });
  const context = await browser.newContext({
    recordHar: {
      path: harPath,
      content: "embed",
    },
  });

  try {
    const page = await context.newPage();
    await page.goto(opts.url, { waitUntil: "networkidle" });

    if (opts.scroll) {
      await slowScroll(page);
    }

    await page.waitForTimeout(waitMs);
    await context.close();
    await browser.close();
  } catch (error) {
    await context.close();
    await browser.close();
    throw error;
  }

  return harPath;
}

async function slowScroll(page: { evaluate: (fn: () => Promise<void>) => Promise<void>; waitForTimeout: (ms: number) => Promise<void> }): Promise<void> {
  await page.evaluate(async () => {
    const g = globalThis as unknown as {
      window: { innerHeight: number; scrollTo: (options: { top: number; behavior?: "smooth" | "auto" }) => void };
      document: { body: { scrollHeight: number } };
      setTimeout: (cb: () => void, ms: number) => unknown;
    };

    const step = Math.max(120, Math.floor(g.window.innerHeight * 0.5));
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    for (let y = 0; y < g.document.body.scrollHeight; y += step) {
      g.window.scrollTo({ top: y, behavior: "smooth" });
      await delay(220);
    }

    await delay(300);

    for (let y = g.document.body.scrollHeight; y > 0; y -= step) {
      g.window.scrollTo({ top: y, behavior: "smooth" });
      await delay(180);
    }

    g.window.scrollTo({ top: 0, behavior: "auto" });
  });

  await page.waitForTimeout(500);
}

function parseArgs(argv: string[]): RecordHarOptions {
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

  if (!out.url) {
    throw new Error(
      "Usage: ts-node src/runner/recordHar.ts --url <url> [--out <path>] [--headful] [--waitMs 5000] [--scroll]",
    );
  }

  return {
    url: out.url,
    out: out.out,
    headful: out.headful === "true",
    waitMs: out.waitMs ? Number(out.waitMs) : 5000,
    scroll: out.scroll === "true",
  };
}

if (require.main === module) {
  (async () => {
    try {
      const options = parseArgs(process.argv.slice(2));
      const outputPath = await recordHar(options);
      process.stdout.write(`${outputPath}\n`);
    } catch (error) {
      process.stderr.write(`${(error as Error).message}\n`);
      process.exit(1);
    }
  })();
}
