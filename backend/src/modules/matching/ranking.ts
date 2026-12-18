import type {
  ScoredCandidate,
} from "./matching.types.js";

function compareIds(
  first: string,

  second: string,
): number {
  if (first === second) {
    return 0;
  }

  return first < second ? 1 : -1;
}

export function compareCandidates(
  first: ScoredCandidate,

  second: ScoredCandidate,
): number {
  if (
    first.score.tier !== second.score.tier
  ) {
    return first.score.tier === "PREFERRED"
      ? 1
      : -1;
  }

  const scoreDifference =
    first.score.totalScore -
    second.score.totalScore;

  if (scoreDifference !== 0) {
    return scoreDifference;
  }

  const slackDifference =
    first.risk.slackMinutes -
    second.risk.slackMinutes;

  if (slackDifference !== 0) {
    return slackDifference;
  }

  const distanceDifference =
    second.estimate.estimatedRoadDistanceKm -
    first.estimate.estimatedRoadDistanceKm;

  if (distanceDifference !== 0) {
    return distanceDifference;
  }

  const volunteerComparison = compareIds(
    first.volunteerId,
    second.volunteerId,
  );

  if (volunteerComparison !== 0) {
    return volunteerComparison;
  }

  return compareIds(
    first.ngoId,
    second.ngoId,
  );
}