import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { getEnvironmentProfile, type EnvironmentProfileName } from "./environment";

export type RecordHarOptions = {
  url: string;
  out?: string;
  headful?: boolean;
  waitMs?: number;
  scroll?: boolean;
  urlParams?: Record<string, string>;
  interactionMode?: "none" | "basic" | "engaged";
  navTimeoutMs?: number;
  environmentProfile?: EnvironmentProfileName;
};

export async function recordHar(opts: RecordHarOptions): Promise<string> {
  if (!opts.url) {
    throw new Error("Missing --url.");
  }

  const waitMs = Number.isFinite(opts.waitMs) ? Number(opts.waitMs) : 5000;
  const navTimeoutMs = Number.isFinite(opts.navTimeoutMs) ? Number(opts.navTimeoutMs) : 45000;
  const interactionMode = opts.interactionMode ?? "none";
  const env = getEnvironmentProfile(opts.environmentProfile);

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const harPath = path.resolve(opts.out ?? `data/runs/${timestamp}.har`);
  const targetUrl = withUrlParams(opts.url, opts.urlParams);
  fs.mkdirSync(path.dirname(harPath), { recursive: true });

  const browser = await chromium.launch({ headless: !opts.headful });
  const context = await browser.newContext({
    recordHar: {
      path: harPath,
      content: "embed",
    },
    userAgent: env.userAgent,
    viewport: env.viewport,
    deviceScaleFactor: env.deviceScaleFactor,
    isMobile: env.isMobile,
    hasTouch: env.hasTouch,
    locale: env.locale,
    timezoneId: env.timezoneId,
  });

  try {
    const page = await context.newPage();
    await gotoWithFallback(page, targetUrl, navTimeoutMs);

    if (opts.scroll) {
      await slowScroll(page);
    }
    if (interactionMode === "basic" || interactionMode === "engaged") {
      await basicInteraction(page);
    }
    if (interactionMode === "engaged") {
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

async function slowScroll(page: {
  evaluate: (fn: () => Promise<void>) => Promise<void>;
  waitForTimeout: (ms: number) => Promise<void>;
}): Promise<void> {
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

async function basicInteraction(page: {
  evaluate: (fn: () => string | null) => Promise<string | null>;
  goto: (url: string, opts?: { waitUntil?: "networkidle" | "domcontentloaded"; timeout?: number }) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
}): Promise<void> {
  const nextUrl = await page.evaluate(() => {
    const g = globalThis as unknown as {
      document: { querySelectorAll: (selector: string) => ArrayLike<{ href?: string }> };
      location: { href: string; origin: string };
    };
    const anchors = Array.from(g.document.querySelectorAll("a[href]"));
    for (const a of anchors) {
      try {
        const href = a.href;
        if (!href) continue;
        const url = new URL(href, g.location.href);
        if (url.origin === g.location.origin) {
          return url.toString();
        }
      } catch {
        // Ignore bad href.
      }
    }
    return null;
  });

  if (!nextUrl) {
    return;
  }
  try {
    await gotoWithFallback(page, nextUrl, 20000);
    await page.waitForTimeout(800);
  } catch {
    // Ignore unstable navigation paths.
  }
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
    interactionMode:
      out.interactionMode === "basic" || out.interactionMode === "engaged" ? out.interactionMode : "none",
    navTimeoutMs: out.navTimeoutMs ? Number(out.navTimeoutMs) : 45000,
    environmentProfile:
      out.environmentProfile === "mobile" || out.environmentProfile === "tablet" || out.environmentProfile === "desktop"
        ? out.environmentProfile
        : "desktop",
  };
}

function withUrlParams(url: string, params: Record<string, string> | undefined): string {
  if (!params || Object.keys(params).length === 0) {
    return url;
  }
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    u.searchParams.set(k, v);
  }
  return u.toString();
}

async function gotoWithFallback(
  page: { goto: (url: string, opts: { waitUntil: "networkidle" | "domcontentloaded"; timeout: number }) => Promise<unknown> },
  url: string,
  timeout: number,
): Promise<void> {
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout });
  } catch {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout });
  }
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
