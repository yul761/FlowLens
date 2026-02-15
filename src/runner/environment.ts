export type EnvironmentProfileName = "desktop" | "mobile" | "tablet";

export type EnvironmentProfile = {
  name: EnvironmentProfileName;
  userAgent: string;
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
  locale: string;
  timezoneId: string;
};

const PROFILES: Record<EnvironmentProfileName, EnvironmentProfile> = {
  desktop: {
    name: "desktop",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    isMobile: false,
    hasTouch: false,
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
  },
  mobile: {
    name: "mobile",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: "en-US",
    timezoneId: "America/New_York",
  },
  tablet: {
    name: "tablet",
    userAgent:
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    viewport: { width: 1024, height: 1366 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "en-US",
    timezoneId: "America/Chicago",
  },
};

export function getEnvironmentProfile(name: EnvironmentProfileName | undefined): EnvironmentProfile {
  if (!name) {
    return PROFILES.desktop;
  }
  return PROFILES[name] ?? PROFILES.desktop;
}

export function parseEnvironmentList(input: string | undefined): EnvironmentProfileName[] {
  if (!input) {
    return ["desktop"];
  }
  const out = input
    .split(",")
    .map((v) => v.trim())
    .filter((v): v is EnvironmentProfileName => v === "desktop" || v === "mobile" || v === "tablet");
  return out.length > 0 ? out : ["desktop"];
}
