import {
  AppError,
} from "../../errors/AppError.js";

import type {
  DatabaseState,
} from "../../database/database.types.js";

import {
  isDonationExpired,
  validateDonationTransition,
} from "../donations/donation.lifecycle.js";

import {
  transitionAssignment,
} from "./assignment.lifecycle.js";

import type {
  Assignment,
  AssignmentTransitionInput,
} from "./assignment.types.js";

export function getAssignmentForUpdate(
  draft: DatabaseState,

  assignmentId: string,

  expectedVersion: number,
): Assignment {
  const assignment =
    draft.assignments.get(assignmentId);

  if (!assignment) {
    throw new AppError(
      "Assignment not found",
      404,
    );
  }

  if (
    assignment.version !== expectedVersion
  ) {
    throw new AppError(
      "Assignment version conflict. Refresh the assignment and retry",
      409,
    );
  }

  return assignment;
}

export function acceptAssignmentInDraft(
  draft: DatabaseState,

  assignmentId: string,

  expectedVersion: number,

  currentTime: string,
): Assignment {
  const assignment = getAssignmentForUpdate(
    draft,

    assignmentId,

    expectedVersion,
  );

  const updatedAssignment =
    transitionAssignment(
      assignment,

      {
        nextStatus: "ACCEPTED",

        actor: "VOLUNTEER",

        currentTime,
      },
    );

  const donation = draft.donations.get(
    assignment.donationId,
  );

  const volunteer = draft.volunteers.get(
    assignment.volunteerId,
  );

  const ngo = draft.ngos.get(
    assignment.ngoId,
  );

  if (!donation || !volunteer || !ngo) {
    throw new AppError(
      "Assignment references missing resources",
      409,
    );
  }

  if (donation.status !== "ASSIGNED") {
    throw new AppError(
      "Donation state is inconsistent with assignment",
      409,
    );
  }

  if (volunteer.status !== "ASSIGNED") {
    throw new AppError(
      "Volunteer is no longer reserved",
      409,
    );
  }

  if (ngo.status !== "ACTIVE") {
    throw new AppError(
      "Assigned NGO is no longer active",
      409,
    );
  }

  if (
    ngo.reservedCapacity <
    assignment.quantity
  ) {
    throw new AppError(
      "NGO reservation is inconsistent",
      409,
    );
  }

  if (
    isDonationExpired(donation, currentTime)
  ) {
    throw new AppError(
      "Donation delivery deadline has passed",
      409,
    );
  }

  validateDonationTransition(
    donation.status,

    "ACCEPTED",
  );

  draft.donations.set(donation.id, {
    ...donation,

    status: "ACCEPTED",

    updatedAt: currentTime,
  });

  draft.assignments.set(
    assignment.id,

    updatedAssignment,
  );

  return updatedAssignment;
}

type ReleaseTransition =
  AssignmentTransitionInput & {
    readonly nextStatus:
      | "REJECTED"
      | "CANCELLED"
      | "TIMED_OUT";
  };

export function releaseAssignmentInDraft(
  draft: DatabaseState,

  assignmentId: string,

  expectedVersion: number,

  transition: ReleaseTransition,
): Assignment {
  const assignment = getAssignmentForUpdate(
    draft,

    assignmentId,

    expectedVersion,
  );

  const updatedAssignment =
    transitionAssignment(
      assignment,

      transition,
    );

  const donation = draft.donations.get(
    assignment.donationId,
  );

  const volunteer = draft.volunteers.get(
    assignment.volunteerId,
  );

  const ngo = draft.ngos.get(
    assignment.ngoId,
  );

  if (!donation || !volunteer || !ngo) {
    throw new AppError(
      "Assignment references missing resources",
      409,
    );
  }

  if (
    donation.status !== assignment.status
  ) {
    throw new AppError(
      "Donation and assignment states are inconsistent",
      409,
    );
  }

  if (volunteer.status !== "ASSIGNED") {
    throw new AppError(
      "Volunteer reservation is inconsistent",
      409,
    );
  }

  if (
    !Number.isSafeInteger(assignment.quantity) ||
    assignment.quantity <= 0 ||
    assignment.quantity !== donation.quantity
  ) {
    throw new AppError(
      "Assignment quantity is inconsistent",
      409,
    );
  }

  if (
    !Number.isSafeInteger(ngo.reservedCapacity) ||
    ngo.reservedCapacity < assignment.quantity
  ) {
    throw new AppError(
      "Cannot release more than the reserved NGO capacity",
      409,
    );
  }

  const currentTime = transition.currentTime;

  const nextDonationStatus =
    isDonationExpired(
      donation,
      currentTime,
    )
      ? "EXPIRED"
      : "AVAILABLE";

  validateDonationTransition(
    donation.status,

    nextDonationStatus,
  );

  const updatedReservedCapacity =
    ngo.reservedCapacity -
    assignment.quantity;

  draft.donations.set(donation.id, {
    ...donation,

    status: nextDonationStatus,

    updatedAt: currentTime,
  });

  draft.volunteers.set(volunteer.id, {
    ...volunteer,

    status:
      transition.reasonCode ===
        "VOLUNTEER_UNAVAILABLE" ||
      transition.reasonCode ===
        "VEHICLE_BREAKDOWN" ||
      transition.nextStatus === "TIMED_OUT"
        ? "OFFLINE"
        : "AVAILABLE",

    updatedAt: currentTime,
  });

  draft.ngos.set(ngo.id, {
    ...ngo,

    reservedCapacity:
      updatedReservedCapacity,

    updatedAt: currentTime,
  });

  draft.assignments.set(
    assignment.id,

    updatedAssignment,
  );

  return updatedAssignment;
}