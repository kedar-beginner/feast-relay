import type {
    AssignmentRepository,
} from "../assignments/assignment.repository.js";

import {
    executeRecoveryInDraft,
} from "./recovery.execution.js";

import type {
    RecoveryExecutionResult,
} from "./recovery.execution.js";


export class RecoveryService {

    constructor(
        private readonly repository:
            AssignmentRepository,

        private readonly clock: () => string =
            () => new Date().toISOString(),
    ) { }

    async recoverAssignment(
        assignmentId: string,
    ): Promise<RecoveryExecutionResult> {

        return this.repository.transaction(
            (draft) => {

                const currentTime = this.clock();

                return executeRecoveryInDraft(
                    draft,
                    assignmentId,
                    currentTime,
                );
            },
        );
    }
}