/** Used until the person tells us their weight (Phase 4). */
export const DEFAULT_WEIGHT_KG = 70
/** Moderate effort, for exercises whose MET value is unknown. */
export const DEFAULT_MET = 4

/** Estimated calories: MET x body weight (kg) x active hours. */
export const estimateKcal = (met: number | null, weightKg: number, seconds: number) =>
  ((met ?? DEFAULT_MET) * weightKg * seconds) / 3600
