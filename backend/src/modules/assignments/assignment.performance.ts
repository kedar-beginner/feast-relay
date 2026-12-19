import {
  parseTimestamp,
  MILLISECONDS_PER_MINUTE,
} from "../../utils/time.js";

import type {
  Assignment,
  DeliveryPerformance,
} from "./assignment.types.js";

export function calculateDeliveryPerformance(
  assignment: Pick<
    Assignment,
    "createdAt" | "decision"
  >,

  deliveryDeadline: string,

  deliveredAt: string,
): DeliveryPerformance {
  const createdMs = parseTimestamp(
    assignment.createdAt,
  );

  const deliveredMs = parseTimestamp(
    deliveredAt,
  );

  const deadlineMs = parseTimestamp(
    deliveryDeadline,
  );

  if (deliveredMs < createdMs) {
    throw new RangeError(
      "Delivery cannot precede assignment creation",
    );
  }

  const predictedDurationMinutes =
    assignment.decision
      .estimatedDurationMinutes;

  if (
    !Number.isFinite(predictedDurationMinutes) ||
    predictedDurationMinutes < 0
  ) {
    throw new RangeError(
      "Invalid predicted delivery duration",
    );
  }

  const actualDurationMinutes =
    (deliveredMs - createdMs) /
    MILLISECONDS_PER_MINUTE;

  const predictionErrorMinutes =
    actualDurationMinutes -
    predictedDurationMinutes;

  const absoluteErrorMinutes =
    Math.abs(predictionErrorMinutes);

  const actualSlackMinutes =
    (deadlineMs - deliveredMs) /
    MILLISECONDS_PER_MINUTE;

  const lateByMinutes = Math.max(
    0,
    -actualSlackMinutes,
  );

  return {
    predictedDurationMinutes,

    actualDurationMinutes,

    predictionErrorMinutes,

    absoluteErrorMinutes,

    actualSlackMinutes,

    lateByMinutes,

    deliveredOnTime:
      deliveredMs <= deadlineMs,

    deliveredAt,
  };
}