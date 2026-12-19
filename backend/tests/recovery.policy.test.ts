import test from "node:test";

import assert from "node:assert/strict";

import {
    shouldRecoverAfterCancellation,
} from "../src/modules/recovery/recovery.policy.js";

import type {
    CancellationReason,
} from "../src/modules/recovery/recovery.policy.js";


const eligibleReasons: CancellationReason[] = [
    "VOLUNTEER_UNAVAILABLE",

    "VEHICLE_BREAKDOWN",

    "TRAFFIC_DISRUPTION",

    "NGO_UNAVAILABLE",
];


const ineligibleReasons: CancellationReason[] = [
    "COORDINATOR_CANCELLED",

    "DEADLINE_EXCEEDED",

    "OTHER",
];


for (const reason of eligibleReasons) {

    test(
        `should automatically recover after ${reason}`,

        () => {

            assert.equal(
                shouldRecoverAfterCancellation(reason),
                true,
            );
        },
    );
}


for (const reason of ineligibleReasons) {

    test(
        `should skip automatic recovery after ${reason}`,

        () => {

            assert.equal(
                shouldRecoverAfterCancellation(reason),
                false,
            );
        },
    );
}