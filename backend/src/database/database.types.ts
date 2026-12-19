import type {
    Donation,
} from "../modules/donations/donation.types.js";

import type {
    Volunteer,
} from "../modules/volunteers/volunteer.types.js";

import type {
    Ngo,
} from "../modules/ngos/ngo.types.js";

import type {
    Assignment,
    AssignmentIdempotencyRecord,
} from "../modules/assignments/assignment.types.js";

export interface DatabaseState {
    donations: Map<string, Donation>;

    volunteers: Map<string, Volunteer>;

    ngos: Map<string, Ngo>;

    assignments: Map<string, Assignment>;

    assignmentIdempotency: Map<
        string,
        AssignmentIdempotencyRecord
    >;
}

export type TransactionOperation<T> = (
    draft: DatabaseState,
) => T;