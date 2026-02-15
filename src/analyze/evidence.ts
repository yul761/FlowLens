export type EvidenceLevel = 1 | 2 | 3 | 4 | 5;

export type EvidenceResult = {
  level: EvidenceLevel;
  explanation: string;
};

export type EvidenceContext = {
  hashOccurrences: number;
  domainOccurrences: number;
  domainCount: number;
  runCount?: number;
  totalRuns?: number;
};

export function assignEvidenceLevel(context: EvidenceContext): EvidenceResult {
  const runCount = context.runCount ?? 1;
  const totalRuns = context.totalRuns ?? 1;

  if (runCount >= 2 && totalRuns >= 2) {
    return {
      level: 5,
      explanation: `Identifier hash persisted across ${runCount}/${totalRuns} runs.`,
    };
  }

  if (context.domainCount >= 2) {
    return {
      level: 4,
      explanation: `Identifier hash appeared across ${context.domainCount} distinct domains in one run.`,
    };
  }

  if (context.domainOccurrences >= 2 || context.hashOccurrences >= 2) {
    return {
      level: 3,
      explanation: `Identifier hash repeated ${context.hashOccurrences} times in run (same-domain repeat signal).`,
    };
  }

  return {
    level: 2,
    explanation: "Identifier-like field observed in request parameters/headers.",
  };
}
