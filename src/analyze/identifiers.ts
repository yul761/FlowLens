import crypto from "node:crypto";
import { etld1 } from "./domain";
import { hostnameFromUrl, pathFromUrl, type NormalizedHarEntry } from "./har";
import { signalTierForKey, type SignalTier } from "./signal-rules";

export type IdentifierWhere = "query" | "header" | "cookie" | "authorization" | "post";

export type IdentifierKind =
  | "click_id"
  | "uuid"
  | "long_hex"
  | "long_token"
  | "id_like_key"
  | "cookie_or_auth"
  | "unknown";

export type IdentifierHit = {
  host: string;
  domain: string;
  urlPath: string;
  where: IdentifierWhere;
  key: string;
  score: number;
  kind: IdentifierKind;
  signalTier: SignalTier;
  redactedValue: string;
  valueHash: string;
  occurrences: number;
};

export type IdentifierExtractionProfile = {
  totalCandidates: number;
  filteredUnreasonableKey: number;
  filteredBrowserHint: number;
  filteredLowScore: number;
  accepted: number;
  acceptedHighValue: number;
  acceptedFunctional: number;
};

type Candidate = {
  where: IdentifierWhere;
  key: string;
  value: string;
};

const CLICK_ID_KEYS = new Set(["gclid", "fbclid", "msclkid", "ttclid"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LONG_HEX_RE = /^[a-f0-9]{24,}$/i;
const BASE64ISH_RE = /^[A-Za-z0-9_-]{30,}={0,2}$/;
const ID_LIKE_KEY_RE = /(id|uid|device|client|session|token|auth)/i;

export function extractIdentifierHits(entries: NormalizedHarEntry[]): IdentifierHit[] {
  const hits: IdentifierHit[] = [];

  for (const entry of entries) {
    const host = hostnameFromUrl(entry.request.url);
    if (!host) {
      continue;
    }

    const domain = etld1(host);
    const urlPath = pathFromUrl(entry.request.url);
    const candidates = extractCandidates(entry);

    for (const c of candidates) {
      if (!isReasonableKey(c.key)) {
        continue;
      }

      const tier = signalTierForKey(c.key);
      if (tier === "browser_hint") {
        continue;
      }

      const scoreMeta = scoreCandidate(c.key, c.value, c.where, tier);
      if (scoreMeta.score < 0.4) {
        continue;
      }

      hits.push({
        host,
        domain,
        urlPath,
        where: c.where,
        key: c.key,
        score: scoreMeta.score,
        kind: scoreMeta.kind,
        signalTier: tier,
        redactedValue: redactValue(c.value),
        valueHash: sha256(c.value),
        occurrences: 1,
      });
    }
  }

  const counts = new Map<string, number>();
  for (const hit of hits) {
    counts.set(hit.valueHash, (counts.get(hit.valueHash) ?? 0) + 1);
  }

  for (const hit of hits) {
    hit.occurrences = counts.get(hit.valueHash) ?? 1;
  }

  return hits.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return b.occurrences - a.occurrences;
  });
}

export function profileIdentifierExtraction(entries: NormalizedHarEntry[]): IdentifierExtractionProfile {
  const profile: IdentifierExtractionProfile = {
    totalCandidates: 0,
    filteredUnreasonableKey: 0,
    filteredBrowserHint: 0,
    filteredLowScore: 0,
    accepted: 0,
    acceptedHighValue: 0,
    acceptedFunctional: 0,
  };

  for (const entry of entries) {
    const candidates = extractCandidates(entry);
    profile.totalCandidates += candidates.length;

    for (const c of candidates) {
      if (!isReasonableKey(c.key)) {
        profile.filteredUnreasonableKey += 1;
        continue;
      }

      const tier = signalTierForKey(c.key);
      if (tier === "browser_hint") {
        profile.filteredBrowserHint += 1;
        continue;
      }

      const scoreMeta = scoreCandidate(c.key, c.value, c.where, tier);
      if (scoreMeta.score < 0.4) {
        profile.filteredLowScore += 1;
        continue;
      }

      profile.accepted += 1;
      if (tier === "high_value" || (scoreMeta.kind !== "unknown" && scoreMeta.score >= 0.72)) {
        profile.acceptedHighValue += 1;
      }
      if (tier === "functional") {
        profile.acceptedFunctional += 1;
      }
    }
  }

  return profile;
}

function extractCandidates(entry: NormalizedHarEntry): Candidate[] {
  const list: Candidate[] = [];

  for (const q of entry.request.queryString) {
    if (q.value) {
      list.push({ where: "query", key: q.name, value: q.value });
    }
  }

  for (const h of entry.request.headers) {
    const key = h.name.toLowerCase();
    if (!h.value) {
      continue;
    }

    if (key === "cookie") {
      list.push(...parseCookieHeader(h.value));
      continue;
    }

    if (key === "authorization") {
      list.push({ where: "authorization", key: h.name, value: h.value });
      continue;
    }

    if (key.startsWith("x-") || key.startsWith("sec-") || key === "user-agent") {
      list.push({ where: "header", key: h.name, value: h.value });
    }
  }

  if (entry.request.postDataText) {
    list.push(...extractPostDataCandidates(entry.request.postDataText));
  }

  return list;
}

function parseCookieHeader(value: string): Candidate[] {
  const out: Candidate[] = [];
  for (const rawPart of value.split(";")) {
    const pair = rawPart.trim();
    if (!pair) {
      continue;
    }
    const eq = pair.indexOf("=");
    if (eq === -1) {
      continue;
    }
    const key = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (!key || !val) {
      continue;
    }
    out.push({ where: "cookie", key, value: val });
  }
  return out;
}

function extractPostDataCandidates(text: string): Candidate[] {
  const out: Candidate[] = [];

  try {
    const params = new URLSearchParams(text);
    let added = false;
    for (const [key, value] of params.entries()) {
      if (value) {
        out.push({ where: "post", key, value });
        added = true;
      }
    }
    if (added) {
      return out;
    }
  } catch {
    // Continue with other parsers.
  }

  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object") {
      flattenObject(parsed, "", out);
      if (out.length > 0) {
        return out;
      }
    }
  } catch {
    // Ignore invalid JSON.
  }

  const tokenMatches = text.match(/[A-Za-z0-9_-]{30,}/g) ?? [];
  for (const match of tokenMatches.slice(0, 10)) {
    out.push({ where: "post", key: "raw_token", value: match });
  }

  return out;
}

function flattenObject(value: unknown, prefix: string, out: Candidate[]): void {
  if (!value || typeof value !== "object") {
    return;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      flattenObject(value[i], `${prefix}[${i}]`, out);
    }
    return;
  }

  const obj = value as Record<string, unknown>;
  for (const [key, child] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof child === "string" || typeof child === "number") {
      out.push({ where: "post", key: fullKey, value: String(child) });
      continue;
    }
    flattenObject(child, fullKey, out);
  }
}

function scoreCandidate(
  key: string,
  value: string,
  where: IdentifierWhere,
  tier: SignalTier,
): { score: number; kind: IdentifierKind } {
  const keyLower = key.toLowerCase();
  const tierBoost = tier === "high_value" ? 0.15 : tier === "functional" ? -0.08 : 0;

  if (CLICK_ID_KEYS.has(keyLower)) {
    return { score: clamp01(0.98 + tierBoost), kind: "click_id" };
  }
  if (UUID_RE.test(value)) {
    return { score: clamp01(0.9 + tierBoost), kind: "uuid" };
  }
  if (LONG_HEX_RE.test(value)) {
    return { score: clamp01(0.82 + tierBoost), kind: "long_hex" };
  }
  if (BASE64ISH_RE.test(value)) {
    return { score: clamp01(0.75 + tierBoost), kind: "long_token" };
  }
  if (looksLikeOpaqueToken(value)) {
    return { score: clamp01(0.68 + tierBoost), kind: "long_token" };
  }

  if (ID_LIKE_KEY_RE.test(keyLower) && value.length >= 6) {
    return { score: clamp01(0.7 + tierBoost), kind: "id_like_key" };
  }

  if ((where === "cookie" || where === "authorization") && value.length >= 8) {
    return { score: clamp01(0.72 + tierBoost), kind: "cookie_or_auth" };
  }

  return { score: clamp01(0.1 + tierBoost), kind: "unknown" };
}

function redactValue(raw: string): string {
  const digest = sha256(raw).slice(0, 12);
  if (raw.length <= 6) {
    return `*** (len=${raw.length}, sha256=${digest})`;
  }
  const head = raw.slice(0, 3);
  const tail = raw.slice(-3);
  return `${head}...${tail} (len=${raw.length}, sha256=${digest})`;
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function isReasonableKey(key: string): boolean {
  if (!key) {
    return false;
  }
  if (key.length > 80) {
    return false;
  }
  if (/\s/.test(key)) {
    return false;
  }
  if (/[{}()<>]/.test(key)) {
    return false;
  }
  return true;
}

function looksLikeOpaqueToken(value: string): boolean {
  if (value.length < 24 || value.length > 512) {
    return false;
  }
  if (/\s/.test(value)) {
    return false;
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return false;
  }
  return /^[A-Za-z0-9._~-]+$/.test(value);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
