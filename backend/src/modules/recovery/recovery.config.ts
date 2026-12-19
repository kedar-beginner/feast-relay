import {
  DEFAULT_TRAVEL_TIME_CONFIG,
} from "../geospatial/travel-time.config.js";

import {
  DEFAULT_DELIVERY_RISK_CONFIG,
} from "../geospatial/delivery-risk.config.js";

import type {
  RecoveryConfig,
} from "./recovery.types.js";

export const DEFAULT_RECOVERY_CONFIG:
  RecoveryConfig = {
    maxAutomaticRecoveryAttempts: 3,

    travelTime: DEFAULT_TRAVEL_TIME_CONFIG,

    deliveryRisk: DEFAULT_DELIVERY_RISK_CONFIG,
  };