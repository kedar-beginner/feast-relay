import type {
  DeliveryRiskConfig,
} from "./geospatial.types.js";

export const DEFAULT_DELIVERY_RISK_CONFIG:
  DeliveryRiskConfig = {
    minimumBufferMinutes: 5,

    proportionalBuffer: 0.2,

    lowRiskCoverage: 2,

    highRiskCoverage: 0.5,
  };