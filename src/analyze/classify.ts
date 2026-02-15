export type TrackerCategory = "ads" | "analytics" | "social" | "unknown";

const ADS_KEYWORDS = [
  "doubleclick",
  "adservice",
  "adsystem",
  "adnxs",
  "taboola",
  "outbrain",
  "criteo",
  "ads",
];

const ANALYTICS_KEYWORDS = [
  "analytics",
  "segment",
  "mixpanel",
  "amplitude",
  "hotjar",
  "datadog",
  "newrelic",
  "sentry",
  "stats",
  "telemetry",
];

const SOCIAL_KEYWORDS = [
  "facebook",
  "instagram",
  "twitter",
  "x.com",
  "tiktok",
  "linkedin",
  "snapchat",
  "pinterest",
];

export function trackerCategory(hostname: string): TrackerCategory {
  const host = hostname.toLowerCase();

  if (containsAny(host, ADS_KEYWORDS)) {
    return "ads";
  }
  if (containsAny(host, ANALYTICS_KEYWORDS)) {
    return "analytics";
  }
  if (containsAny(host, SOCIAL_KEYWORDS)) {
    return "social";
  }
  return "unknown";
}

export function looksLikeTracker(hostname: string): boolean {
  return trackerCategory(hostname) !== "unknown";
}

function containsAny(value: string, needles: string[]): boolean {
  return needles.some((needle) => value.includes(needle));
}
