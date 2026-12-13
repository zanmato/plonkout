/**
 * Pure helpers for training plans: the weight a set is planned at, target
 * descriptions and how well a session went.
 */
import type {
  Arm,
  Comparison,
  PlannedExercise,
  PlannedSession,
  Target,
} from "@/types/domain";

export type DominantArm = "left" | "right";

/**
 * The weight the non dominant arm works with, rounded to a half, which is
 * what plates and stacks allow. Must match OffArmWeight on the server.
 */
export function offArmWeight(weight: number, percent: number): number {
  return Math.round(((weight * percent) / 100) * 2) / 2;
}

/**
 * The weight a set of a target is planned at. Targets list the dominant arm's
 * weight, a single arm exercise's off arm set gets its share of it. A target
 * for one arm only lists that arm's own weight.
 */
export function targetWeightFor(
  target: Target,
  planned: Pick<PlannedExercise, "singleArm" | "offArmPercent"> | undefined,
  arm: Arm,
  dominantArm: DominantArm,
): number | null {
  if (target.weight === null || target.arm) return target.weight;
  const offArm = planned?.singleArm && arm && arm !== "both" && arm !== dominantArm;
  if (offArm && planned.offArmPercent !== null) {
    return offArmWeight(target.weight, planned.offArmPercent);
  }
  return target.weight;
}

const number = (value: number) => String(Number(value.toFixed(2)));

/** "8 to 9", "8" or "" for an RPE range. */
export function formatRange(min: number | null, max: number | null, to = "to"): string {
  if (min !== null && max !== null && min !== max) return `${number(min)} ${to} ${number(max)}`;
  const only = min ?? max;
  return only === null ? "" : number(only);
}

/** Reps or the time of a hold, whichever the target prescribes. */
function amount(target: Target): string {
  if (target.reps !== null) return String(target.reps);
  return target.time;
}

export interface FormatOptions {
  unit: string;
  /** The word between the ends of a range, "to" in English. */
  to?: string;
  /** Overrides the target's weight, e.g. for an off arm set. */
  weight?: number | null;
}

/** A target's prescription, e.g. "3 × 5 @ 130 kg, RPE 7 to 8". */
export function formatTarget(target: Target, { unit, to = "to", weight = target.weight }: FormatOptions): string {
  const reps = amount(target);
  let text = reps ? `${target.sets} × ${reps}` : `${target.sets} ×`;
  if (weight !== null) text += ` @ ${number(weight)} ${unit}`;
  const rpe = formatRange(target.rpeMin, target.rpeMax, to);
  if (rpe) text += `, RPE ${rpe}`;
  return text;
}

/** What one set of a target asks for, e.g. "Top set · 145 kg × 5 · RPE 8 to 9". */
export function formatSetTarget(target: Target, { unit, to = "to", weight = target.weight }: FormatOptions): string {
  const reps = amount(target);
  const load = [weight !== null ? `${number(weight)} ${unit}` : "", reps].filter(Boolean).join(" × ");
  const rpe = formatRange(target.rpeMin, target.rpeMax, to);
  return [target.setType, load, rpe ? `RPE ${rpe}` : ""].filter(Boolean).join(" · ");
}

export interface Compliance {
  met: number;
  total: number;
}

/** How many of a session's targets were met. */
export function complianceOf(comparison: Comparison): Compliance {
  const targets = comparison.exercises.flatMap((exercise) => exercise.targets);
  return { met: targets.filter((target) => target.met).length, total: targets.length };
}

/**
 * Sessions that are done with, newest first. Skipped sessions have no date,
 * so the plan's order stands in for when they happened.
 */
export function doneSessions(sessions: PlannedSession[]): PlannedSession[] {
  return sessions
    .filter((session) => session.status === "completed" || session.status === "skipped")
    .sort((a, b) => b.position - a.position);
}

/** One prescribed set of a session: a target's set number, for one arm */
export interface PlannedSlot {
  targetId: string;
  targetSeq: number;
  arm: "" | "left" | "right";
}

/**
 * Every set a planned exercise prescribes, in the plan's order. Must match
 * prefill in server/internal/plan/start.go: a single arm exercise gets a set
 * per arm, the dominant one first, unless the target is for one arm only.
 */
export function plannedSlots(planned: Pick<PlannedExercise, "singleArm" | "targets">, dominantArm: DominantArm): PlannedSlot[] {
  const offArm = dominantArm === "left" ? "right" : "left";
  return planned.targets.flatMap((target) =>
    Array.from({ length: target.sets }, (_, i): PlannedSlot[] => {
      const slot = (arm: PlannedSlot["arm"]) => ({ targetId: target.id, targetSeq: i + 1, arm });
      if (target.arm) return [slot(target.arm)];
      if (!planned.singleArm) return [slot("")];
      return [slot(dominantArm), slot(offArm)];
    }).flat(),
  );
}

const slotKey = (slot: { targetId?: string; targetSeq?: number; arm?: string }) =>
  `${slot.targetId}:${slot.targetSeq ?? 0}:${slot.arm === "both" ? "" : (slot.arm ?? "")}`;

/** The prescribed sets of a planned exercise that the workout has no set for */
export function missingSlots(
  planned: Pick<PlannedExercise, "singleArm" | "targets">,
  sets: readonly { targetId?: string; targetSeq?: number; arm?: string }[],
  dominantArm: DominantArm,
): PlannedSlot[] {
  const present = new Set(sets.filter((set) => set.targetId).map(slotKey));
  return plannedSlots(planned, dominantArm).filter((slot) => !present.has(slotKey(slot)));
}

/**
 * Where a missing slot goes back among a workout's sets: before the first set
 * that comes later in the plan, else after the last set linked to the plan,
 * else at the end.
 */
export function slotPosition(
  slot: PlannedSlot,
  sets: readonly { targetId?: string; targetSeq?: number; arm?: string }[],
  order: readonly PlannedSlot[],
): number {
  const rank = new Map(order.map((s, i) => [slotKey(s), i]));
  const mine = rank.get(slotKey(slot)) ?? Infinity;
  const later = sets.findIndex((set) => set.targetId && (rank.get(slotKey(set)) ?? -1) > mine);
  if (later !== -1) return later;
  const lastLinked = sets.findLastIndex((set) => set.targetId);
  return lastLinked === -1 ? sets.length : lastLinked + 1;
}
