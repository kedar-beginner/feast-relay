import type {
    RecoveryTriggerResult,
} from "../recovery/recovery.trigger.js";


export const RECOVERY_EVENT_SOURCES = [
    "VOLUNTEER_REJECTION",

    "ASSIGNMENT_CANCELLATION",

    "ACCEPTANCE_TIMEOUT",

    "MANUAL",
] as const;


export type RecoveryEventSource =
    typeof RECOVERY_EVENT_SOURCES[number];


export type RecoveryEventOutcome = Exclude<
    RecoveryTriggerResult["outcome"],
    "ALREADY_RECOVERED"
>;


export interface RecoveryEvent {

    readonly id: string;

    readonly originalAssignmentId: string;

    readonly replacementAssignmentId: string | null;

    readonly source: RecoveryEventSource;

    readonly outcome: RecoveryEventOutcome;

    readonly requiresManualIntervention: boolean;

    readonly recordedAt: string;

    readonly executionDurationMs: number;
}