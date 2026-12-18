import type {
  ScoringConfig,
} from "./matching.types.js";

export const DEFAULT_SCORING_CONFIG:
  ScoringConfig = {
    weights: {
      reliability: 0.45,

      distance: 0.20,

      duration: 0.15,

      utilization: 0.20,
    },

    referenceDistanceKm: 10,

    referenceDurationMinutes: 30,
  };