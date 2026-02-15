import fs from "node:fs";
import path from "node:path";

export type HarHeader = { name: string; value: string };
export type HarQuery = { name: string; value: string };

export type NormalizedHarEntry = {
  startedDateTime: string;
  request: {
    url: string;
    method: string;
    headers: HarHeader[];
    queryString: HarQuery[];
    postDataText?: string;
  };
  response: {
    status: number;
    headers: HarHeader[];
    content: {
      size: number;
      mimeType?: string;
    };
  };
  timings: Record<string, unknown>;
};

export type HarFile = {
  log?: {
    entries?: unknown[];
  };
};

export function loadHar(harPath: string): HarFile {
  const abs = path.resolve(harPath);
  const raw = fs.readFileSync(abs, "utf8");
  return JSON.parse(raw) as HarFile;
}

export function getEntries(har: HarFile): NormalizedHarEntry[] {
  const entries = Array.isArray(har.log?.entries) ? har.log?.entries : [];
  return entries.map((entry) => normalizeEntry(entry as Record<string, unknown>));
}

function normalizeEntry(entry: Record<string, unknown>): NormalizedHarEntry {
  const req = (entry.request as Record<string, unknown> | undefined) ?? {};
  const res = (entry.response as Record<string, unknown> | undefined) ?? {};
  const resContent = (res.content as Record<string, unknown> | undefined) ?? {};
  const postData = (req.postData as Record<string, unknown> | undefined) ?? {};

  const queryFromHar = normalizePairs(req.queryString);
  const queryFromUrl = parseQueryFromUrl(asString(req.url));

  const mergedQuery = new Map<string, string>();
  for (const q of [...queryFromHar, ...queryFromUrl]) {
    if (!mergedQuery.has(`${q.name}=${q.value}`)) {
      mergedQuery.set(`${q.name}=${q.value}`, "1");
    }
  }

  return {
    startedDateTime: asString(entry.startedDateTime),
    request: {
      url: asString(req.url),
      method: asString(req.method),
      headers: normalizePairs(req.headers),
      queryString: [...mergedQuery.keys()].map((kv) => {
        const [name, ...rest] = kv.split("=");
        return { name, value: rest.join("=") };
      }),
      postDataText: asOptionalString(postData.text),
    },
    response: {
      status: asNumber(res.status),
      headers: normalizePairs(res.headers),
      content: {
        size: asNumber(resContent.size),
        mimeType: asOptionalString(resContent.mimeType),
      },
    },
    timings: (entry.timings as Record<string, unknown> | undefined) ?? {},
  };
}

function normalizePairs(input: unknown): HarHeader[] {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .map((p) => {
      const rec = (p as Record<string, unknown>) ?? {};
      return {
        name: asString(rec.name),
        value: asString(rec.value),
      };
    })
    .filter((p) => p.name.length > 0);
}

function parseQueryFromUrl(url: string): HarQuery[] {
  try {
    const u = new URL(url);
    const result: HarQuery[] = [];
    u.searchParams.forEach((value, name) => {
      result.push({ name, value });
    });
    return result;
  } catch {
    return [];
  }
}

function asString(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function asOptionalString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function asNumber(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export function hostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function pathFromUrl(url: string): string {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return "/";
  }
}

export function inferPageUrlFromEntries(entries: NormalizedHarEntry[]): string {
  if (entries.length === 0) {
    return "";
  }

  const sorted = [...entries].sort((a, b) => {
    const aTime = Date.parse(a.startedDateTime || "");
    const bTime = Date.parse(b.startedDateTime || "");
    if (Number.isNaN(aTime) || Number.isNaN(bTime)) {
      return 0;
    }
    return aTime - bTime;
  });

  return sorted[0]?.request.url ?? "";
}
