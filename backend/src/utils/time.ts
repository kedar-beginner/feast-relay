import { z } from "zod";

const timestampSchema = z.iso.datetime({
  offset: true,
});

export const MILLISECONDS_PER_MINUTE = 60_000;

export function parseTimestamp(
  timestamp: string,
): number {
  const result = timestampSchema.safeParse(timestamp);

  if (!result.success) {
    throw new RangeError(
      "Invalid ISO timestamp",
    );
  }

  const milliseconds = Date.parse(result.data);

  if (!Number.isFinite(milliseconds)) {
    throw new RangeError(
      "Invalid ISO timestamp",
    );
  }

  return milliseconds;
}