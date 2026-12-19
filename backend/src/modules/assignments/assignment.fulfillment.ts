import {
  AppError,
} from "../../errors/AppError.js";

import {
  parseTimestamp,
} from "../../utils/time.js";

import type {
  DatabaseState,
} from "../../database/database.types.js";

import {
  validateDonationTransition,
  isDonationExpired,
} from "../donations/donation.lifecycle.js";

import {
  getAssignmentForUpdate,
} from "./assignment.actions.js";

import {
  transitionAssignment,
} from "./assignment.lifecycle.js";

import {
  calculateDeliveryPerformance,
} from "./assignment.performance.js";

import type {
  Assignment,
  AssignmentTransitionInput,
  FulfillmentAction,
} from "./assignment.types.js";

import type {
  FulfillmentInput,
  ReportExceptionInput,
} from "./assignment.schema.js";

import type {
  DonationStatus,
} from "../donations/donation.types.js";

export type FulfillmentCommand =
  | {
      readonly action:
        | "PICKUP"
        | "START_TRANSIT"
        | "DELIVER"
        | "RESUME_TRANSIT";

      readonly input: FulfillmentInput;
    }
  | {
      readonly action: "REPORT_EXCEPTION";

      readonly input: ReportExceptionInput;
    };

const REQUIRED_ASSIGNMENT_STATES:
  Readonly<
    Record<
      FulfillmentAction,
      readonly Assignment["status"][]
    >
  > = {
    PICKUP: [
      "ACCEPTED",
    ],

    START_TRANSIT: [
      "PICKED_UP",
    ],

    DELIVER: [
      "IN_TRANSIT",
    ],

    REPORT_EXCEPTION: [
      "PICKED_UP",
      "IN_TRANSIT",
    ],

    RESUME_TRANSIT: [
      "EXCEPTION",
    ],
  };

function buildTransition(
  command: FulfillmentCommand,

  currentTime: string,
): AssignmentTransitionInput {
  switch (command.action) {
    case "PICKUP":
      return {
        nextStatus: "PICKED_UP",

        actor: "VOLUNTEER",

        currentTime,
      };

    case "START_TRANSIT":
      return {
        nextStatus: "IN_TRANSIT",

        actor: "VOLUNTEER",

        currentTime,
      };

    case "DELIVER":
      return {
        nextStatus: "DELIVERED",

        actor: "VOLUNTEER",

        currentTime,
      };

    case "REPORT_EXCEPTION":
      return {
        nextStatus: "EXCEPTION",

        actor: "VOLUNTEER",

        currentTime,

        reasonCode:
          command.input.reasonCode,
      };

    case "RESUME_TRANSIT":
      return {
        nextStatus: "IN_TRANSIT",

        actor: "COORDINATOR",

        currentTime,
      };
  }
}

export function fulfillAssignmentInDraft(
  draft: DatabaseState,

  assignmentId: string,

  command: FulfillmentCommand,

  currentTime: string,
): Assignment {
  const assignment = getAssignmentForUpdate(
    draft,

    assignmentId,

    command.input.expectedVersion,
  );

  const allowedStates =
    REQUIRED_ASSIGNMENT_STATES[
      command.action
    ];

  if (
    !allowedStates.includes(
      assignment.status,
    )
  ) {
    throw new AppError(
      `Cannot perform ${command.action} on an assignment in ${assignment.status} state`,
      409,
    );
  }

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

  const expectedVolunteerStatus =
    assignment.status === "ACCEPTED"
      ? "ASSIGNED"
      : "ON_DELIVERY";

  if (
    volunteer.status !== expectedVolunteerStatus
  ) {
    throw new AppError(
      "Volunteer state is inconsistent",
      409,
    );
  }

  const capacityValues = [
    ngo.totalCapacity,
    ngo.reservedCapacity,
    ngo.receivedQuantity,
  ];

  if (
    capacityValues.some(
      (value) =>
        !Number.isSafeInteger(value) ||
        value < 0,
    ) ||
    ngo.reservedCapacity <
      assignment.quantity ||
    ngo.reservedCapacity +
      ngo.receivedQuantity >
      ngo.totalCapacity
  ) {
    throw new AppError(
      "NGO capacity state is inconsistent",
      409,
    );
  }

  if (command.action === "PICKUP") {
    if (
      parseTimestamp(currentTime) <
      parseTimestamp(
        donation.pickupAvailableAt,
      )
    ) {
      throw new AppError(
        "Food is not yet available for pickup",
        409,
      );
    }

    if (
      isDonationExpired(
        donation,
        currentTime,
      )
    ) {
      throw new AppError(
        "Donation delivery deadline has passed",
        409,
      );
    }

    if (ngo.status !== "ACTIVE") {
      throw new AppError(
        "Assigned NGO is no longer active",
        409,
      );
    }
  }

  if (
    (
      command.action === "START_TRANSIT" ||
      command.action === "RESUME_TRANSIT"
    ) &&
    ngo.status !== "ACTIVE"
  ) {
    throw new AppError(
      "Cannot begin transportation to an inactive NGO",
      409,
    );
  }

  const transition = buildTransition(
    command,

    currentTime,
  );

  const updatedAssignment =
    transitionAssignment(
      assignment,

      transition,
    );

  const nextDonationStatus:
    DonationStatus =
      command.action === "PICKUP"
        ? "PICKED_UP"
        : command.action === "DELIVER"
          ? "DELIVERED"
          : command.action === "REPORT_EXCEPTION"
            ? "EXCEPTION"
            : "IN_TRANSIT";

  validateDonationTransition(
    donation.status,

    nextDonationStatus,
  );

  draft.donations.set(donation.id, {
    ...donation,

    status: nextDonationStatus,

    updatedAt: currentTime,
  });

  if (command.action === "PICKUP") {
    draft.volunteers.set(volunteer.id, {
      ...volunteer,

      status: "ON_DELIVERY",

      updatedAt: currentTime,
    });
  }

  if (command.action === "DELIVER") {
    const reservedCapacity =
      ngo.reservedCapacity -
      assignment.quantity;

    const receivedQuantity =
      ngo.receivedQuantity +
      assignment.quantity;

    if (
      reservedCapacity < 0 ||
      receivedQuantity >
        ngo.totalCapacity ||
      reservedCapacity +
        receivedQuantity >
        ngo.totalCapacity
    ) {
      throw new AppError(
        "Delivery would violate NGO capacity",
        409,
      );
    }

    draft.ngos.set(ngo.id, {
      ...ngo,

      reservedCapacity,

      receivedQuantity,

      updatedAt: currentTime,
    });

    draft.volunteers.set(volunteer.id, {
      ...volunteer,

      status: "AVAILABLE",

      updatedAt: currentTime,
    });

    const performance =
      calculateDeliveryPerformance(
        assignment,

        donation.deliveryDeadline,

        currentTime,
      );

    const deliveredAssignment: Assignment = {
      ...updatedAssignment,

      performance,
    };

    draft.assignments.set(
      assignment.id,

      deliveredAssignment,
    );

    return deliveredAssignment;
  }

  draft.assignments.set(
    assignment.id,

    updatedAssignment,
  );

  return updatedAssignment;
}