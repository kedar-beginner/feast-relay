import type {
    InMemoryDatabase,
} from "../../database/in-memory.database.js";

import type {
    TransactionOperation,
} from "../../database/database.types.js";

import type {
    Assignment,
    AssignmentIdempotencyRecord,
} from "./assignment.types.js";

import {
    isActiveAssignment,
} from "./assignment.lifecycle.js";

export interface AssignmentRepository {
    findById(
        id: string,
    ): Promise<Assignment | null>;

    findAll(): Promise<Assignment[]>;

    findByDonationId(
        donationId: string,
    ): Promise<Assignment[]>;

    findActive(): Promise<Assignment[]>;

    transaction<T>(
        operation: TransactionOperation<T>,
    ): T;

    findIdempotencyRecord(
        key: string,
    ): AssignmentIdempotencyRecord | null;
}

export class InMemoryAssignmentRepository
    implements AssignmentRepository {
    constructor(
        private readonly database: InMemoryDatabase,
    ) { }

    async findById(
        id: string,
    ): Promise<Assignment | null> {
        const assignment =
            this.database.tables.assignments.get(id);

        return assignment
            ? structuredClone(assignment)
            : null;
    }

    async findAll(): Promise<Assignment[]> {
        return Array.from(
            this.database.tables.assignments.values(),
            (assignment) =>
                structuredClone(assignment),
        );
    }

    async findByDonationId(
        donationId: string,
    ): Promise<Assignment[]> {
        return Array.from(
            this.database.tables.assignments.values(),
        )
            .filter(
                (assignment) =>
                    assignment.donationId === donationId,
            )
            .map((assignment) =>
                structuredClone(assignment),
            );
    }

    async findActive(): Promise<Assignment[]> {
        return Array.from(
            this.database.tables.assignments.values(),
        )
            .filter((assignment) =>
                isActiveAssignment(assignment.status),
            )
            .map((assignment) =>
                structuredClone(assignment),
            );
    }

    transaction<T>(
        operation: TransactionOperation<T>,
    ): T {
        return this.database.transaction(operation);
    }

    findIdempotencyRecord(
        key: string,
    ): AssignmentIdempotencyRecord | null {
        const record =
            this.database.tables
                .assignmentIdempotency.get(key);

        return record
            ? structuredClone(record)
            : null;
    }
}