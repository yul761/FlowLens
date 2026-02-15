export type SignalTier = "high_value" | "functional" | "browser_hint" | "neutral";

const HIGH_VALUE_KEYS = [
  "gclid",
  "fbclid",
  "msclkid",
  "ttclid",
  "dclid",
  "evtid",
  "sigh",
  "_fbp",
  "_fbc",
  "visitor",
  "x-goog-visitor-id",
  "device_id",
  "client_id",
  "session_id",
  "adid",
  "advertising_id",
];

const FUNCTIONAL_KEYS = [
  "csrf",
  "xsrf",
  "nonce",
  "captcha",
  "challenge",
  "integrity",
  "cache",
  "etag",
  "pref",
  "lang",
  "locale",
  "theme",
  "consent",
];

const BROWSER_HINT_PREFIX = ["sec-ch-", "sec-fetch-"];
const BROWSER_HINT_EXACT = ["accept-language", "user-agent", "upgrade-insecure-requests"];

export function signalTierForKey(key: string): SignalTier {
  const k = key.toLowerCase();

  if (BROWSER_HINT_PREFIX.some((p) => k.startsWith(p)) || BROWSER_HINT_EXACT.includes(k)) {
    return "browser_hint";
  }
  if (HIGH_VALUE_KEYS.some((token) => k.includes(token))) {
    return "high_value";
  }
  if (FUNCTIONAL_KEYS.some((token) => k.includes(token))) {
    return "functional";
  }
  return "neutral";
}
