import type { JourneyStageStatus, PatientJourneyStage } from "../types/patientOverview";

export type SemanticTone = "completed" | "action" | "progress" | "neutral";

export interface JourneyPhaseDefinition {
  phaseNumber: number;
  eyebrow: string;
  title: string;
  stageKeys: readonly string[];
}

export interface PatientJourneyPhaseSummary {
  phaseNumber: number;
  eyebrow: string;
  title: string;
  tone: SemanticTone;
  statusLabel: string;
  completedCount: number;
  totalCount: number;
  completedDate: string | null;
  stages: PatientJourneyStage[];
  isCurrent: boolean;
}

export const PATIENT_JOURNEY_PHASES: readonly JourneyPhaseDefinition[] = [
  {
    phaseNumber: 1,
    eyebrow: "PHASE 1",
    title: "Getting Started",
    stageKeys: ["enquiry", "profile"],
  },
  {
    phaseNumber: 2,
    eyebrow: "PHASE 2",
    title: "Medical Information",
    stageKeys: ["records", "case_prepared", "human_review", "patient_approval"],
  },
  {
    phaseNumber: 3,
    eyebrow: "PHASE 3",
    title: "Hospital Discovery",
    stageKeys: ["hospitals_and_consent", "hospital_review"],
  },
  {
    phaseNumber: 4,
    eyebrow: "PHASE 4",
    title: "Treatment Decision",
    stageKeys: ["estimates_or_quotes", "select_hospital"],
  },
  {
    phaseNumber: 5,
    eyebrow: "PHASE 5",
    title: "Care Coordination",
    stageKeys: ["travel_coordination", "follow_up"],
  },
];

/** Map workflow stage status to CareGo's semantic colour tokens (Completed / Action needed / In progress / Not started). */
export function getStageSemanticTone(status: JourneyStageStatus): SemanticTone {
  if (status === "Completed") return "completed";
  if (status === "Awaiting patient") return "action";
  if (
    status === "In progress" ||
    status === "Awaiting CareGo review" ||
    status === "Awaiting hospital response"
  ) {
    return "progress";
  }
  return "neutral";
}

/** Group flat 12 backend workflow stages into 5 patient-friendly phases without altering real stage data. */
export function groupStagesIntoPhases(
  stages: readonly PatientJourneyStage[],
): {
  phases: PatientJourneyPhaseSummary[];
  currentPhaseNumber: number;
  progressPercent: number;
} {
  const byKey = new Map(stages.map((s) => [s.key, s]));

  const rawPhases = PATIENT_JOURNEY_PHASES.map((def) => {
    const phaseStages = def.stageKeys
      .map((key) => byKey.get(key))
      .filter((item): item is PatientJourneyStage => Boolean(item));

    const applicableStages = phaseStages.filter((s) => s.status !== "Not applicable");
    const completedCount = phaseStages.filter((s) => s.status === "Completed").length;
    const totalCount = phaseStages.length;

    const hasActionNeeded = phaseStages.some((s) => s.status === "Awaiting patient");
    const hasInProgress = phaseStages.some(
      (s) =>
        s.status === "In progress" ||
        s.status === "Awaiting CareGo review" ||
        s.status === "Awaiting hospital response",
    );

    const allApplicableCompleted =
      applicableStages.length > 0 && applicableStages.every((s) => s.status === "Completed");

    let tone: SemanticTone = "neutral";
    let statusLabel = "Not started";

    if (allApplicableCompleted) {
      tone = "completed";
      statusLabel = "Completed";
    } else if (hasActionNeeded) {
      tone = "action";
      statusLabel = "Action needed";
    } else if (hasInProgress || completedCount > 0) {
      tone = "progress";
      statusLabel = "In progress";
    }

    const dates = phaseStages
      .map((s) => s.completedAt)
      .filter((d): d is string => Boolean(d))
      .sort();
    const completedDate = allApplicableCompleted && dates.length > 0 ? dates[dates.length - 1] : null;

    return {
      phaseNumber: def.phaseNumber,
      eyebrow: def.eyebrow,
      title: def.title,
      tone,
      statusLabel,
      completedCount,
      totalCount,
      completedDate,
      stages: phaseStages,
    };
  });

  // Identify the current active phase (first incomplete phase with activity or first non-completed phase)
  const firstActive =
    rawPhases.find((p) => p.tone === "action" || p.tone === "progress") ??
    rawPhases.find((p) => p.tone !== "completed") ??
    rawPhases[rawPhases.length - 1];

  const currentPhaseNumber = firstActive ? firstActive.phaseNumber : 1;

  const phases: PatientJourneyPhaseSummary[] = rawPhases.map((p) => ({
    ...p,
    isCurrent: p.phaseNumber === currentPhaseNumber,
  }));

  const completedTotal = stages.filter((s) => s.status === "Completed").length;
  const applicableTotal = stages.filter((s) => s.status !== "Not applicable").length || stages.length || 1;
  const progressPercent = Math.round((completedTotal / applicableTotal) * 100);

  return {
    phases,
    currentPhaseNumber,
    progressPercent,
  };
}
