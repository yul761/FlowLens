export type ScenarioName = "baseline" | "engaged" | "ad-click";

export type ScenarioConfig = {
  name: ScenarioName;
  waitMs: number;
  scroll: boolean;
  interactionMode: "none" | "basic" | "engaged";
  urlParams?: Record<string, string>;
  note: string;
};

export function getScenarioConfig(name: ScenarioName): ScenarioConfig {
  if (name === "engaged") {
    return {
      name,
      waitMs: 10000,
      scroll: true,
      interactionMode: "engaged",
      note: "Simulates deeper browsing with scrolling + one same-origin navigation.",
    };
  }

  if (name === "ad-click") {
    const seed = shortSeed();
    return {
      name,
      waitMs: 8000,
      scroll: true,
      interactionMode: "basic",
      urlParams: {
        utm_source: "flowlens",
        utm_medium: "research",
        utm_campaign: `matrix_${seed}`,
        gclid: `testgclid_${seed}`,
        fbclid: `testfbclid_${seed}`,
      },
      note: "Injects attribution-like click params to observe downstream propagation.",
    };
  }

  return {
    name: "baseline",
    waitMs: 5000,
    scroll: false,
    interactionMode: "none",
    note: "Simple landing capture with no extra interaction.",
  };
}

export function parseScenarioList(input: string | undefined): ScenarioName[] {
  if (!input) {
    return ["baseline", "engaged", "ad-click"];
  }

  const allowed: ScenarioName[] = ["baseline", "engaged", "ad-click"];
  const out = input
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .filter((v): v is ScenarioName => allowed.includes(v as ScenarioName));

  return out.length > 0 ? out : ["baseline"];
}

function shortSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}
