import type {
    Assignment,
} from "../modules/assignments/assignment.types.js";

import {
    estimateRescueTime,
} from "../modules/geospatial/travel-time.js";

import type {
    SimulationEnvironment,
} from "./simulation.environment.js";


export type SimulationDeliveryOutcome =
    | "DELIVERED"
    | "EXPIRED_BEFORE_PICKUP"
    | "STALE_EVENT";


export interface SimulationDeliveryResult {

    readonly assignmentId: string;

    readonly donationId: string;

    readonly outcome: SimulationDeliveryOutcome;

    readonly assignment: Assignment;

    readonly processedAt: string;
}


export type SimulationDeliveryHandler = (
    result: SimulationDeliveryResult,
) => void | Promise<void>;


export function calculateSimulationDeliveryTimeline(
    environment: SimulationEnvironment,

    assignment: Assignment,
) {

    if (assignment.status !== "ACCEPTED") {

        throw new Error(
            "Delivery scheduling requires an accepted assignment",
        );
    }

    const state = environment.database.tables;

    const donation = state.donations.get(
        assignment.donationId,
    );

    const volunteer = state.volunteers.get(
        assignment.volunteerId,
    );

    const ngo = state.ngos.get(
        assignment.ngoId,
    );

    if (!donation || !volunteer || !ngo) {

        throw new Error(
            "Delivery simulation references missing resources",
        );
    }

    return estimateRescueTime({

        volunteer: {
            latitude: volunteer.latitude,

            longitude: volunteer.longitude,
        },

        pickup: {
            latitude: donation.latitude,

            longitude: donation.longitude,
        },

        ngo: {
            latitude: ngo.latitude,

            longitude: ngo.longitude,
        },

        vehicleType: volunteer.vehicleType,

        currentTime:
            environment.clock.nowISO(),

        pickupAvailableAt:
            donation.pickupAvailableAt,
    });
}


function getCurrentAssignment(
    environment: SimulationEnvironment,

    assignmentId: string,
): Assignment {

    const assignment =
        environment.database.tables
            .assignments.get(assignmentId);

    if (!assignment) {

        throw new Error(
            `Simulation assignment missing: ${assignmentId}`,
        );
    }

    return structuredClone(assignment);
}


function isCurrentAssignment(
    current: Assignment,

    expected: Assignment,
): boolean {

    return (
        current.status === expected.status &&
        current.version === expected.version
    );
}


function updateSimulatedVolunteerLocation(
    environment: SimulationEnvironment,

    assignment: Assignment,
): void {

    environment.database.transaction(
        (draft) => {

            const volunteer =
                draft.volunteers.get(
                    assignment.volunteerId,
                );

            const ngo =
                draft.ngos.get(
                    assignment.ngoId,
                );

            if (!volunteer || !ngo) {

                throw new Error(
                    "Cannot update simulated volunteer location",
                );
            }

            if (volunteer.status !== "AVAILABLE") {

                throw new Error(
                    "Delivered volunteer must be available",
                );
            }

            draft.volunteers.set(
                volunteer.id,

                {
                    ...volunteer,

                    latitude: ngo.latitude,

                    longitude: ngo.longitude,

                    updatedAt:
                        environment.clock.nowISO(),
                },
            );
        },
    );
}


export function scheduleSimulationDelivery(
    environment: SimulationEnvironment,

    assignment: Assignment,

    onComplete: SimulationDeliveryHandler,
): void {

    const {
        scheduler,
        clock,
        assignmentService,
    } = environment;


    const timeline =
        calculateSimulationDeliveryTimeline(
            environment,

            assignment,
        );


    const pickupTime =
        Date.parse(timeline.pickupCompletedAt);

    const deliveryTime =
        Date.parse(timeline.deliveryCompletedAt);


    if (
        !Number.isSafeInteger(pickupTime) ||
        !Number.isSafeInteger(deliveryTime) ||
        pickupTime < clock.now() ||
        deliveryTime < pickupTime
    ) {

        throw new Error(
            "Invalid simulated delivery timeline",
        );
    }


    const donation =
        environment.database.tables
            .donations.get(assignment.donationId);

    if (!donation) {

        throw new Error(
            "Simulation donation not found",
        );
    }


    const deadline =
        Date.parse(donation.deliveryDeadline);


    if (
        !Number.isSafeInteger(deadline) ||
        deadline < clock.now()
    ) {

        throw new Error(
            "Invalid or elapsed delivery deadline",
        );
    }


    async function reportResult(
        outcome: SimulationDeliveryOutcome,

        updatedAssignment: Assignment,
    ): Promise<void> {

        await onComplete({

            assignmentId: assignment.id,

            donationId: assignment.donationId,

            outcome,

            assignment: updatedAssignment,

            processedAt: clock.nowISO(),
        });
    }


    // Stage 1: Handle expiration before food collection.

    if (pickupTime >= deadline) {

        scheduler.scheduleAt(

            deadline,

            "VOLUNTEER_DISRUPTION",

            async () => {

                const current = getCurrentAssignment(
                    environment,

                    assignment.id,
                );

                if (
                    !isCurrentAssignment(
                        current,
                        assignment,
                    )
                ) {

                    await reportResult(
                        "STALE_EVENT",
                        current,
                    );

                    return;
                }

                const cancelled =
                    await assignmentService
                        .cancelAssignment(
                            current.id,

                            {
                                expectedVersion:
                                    current.version,

                                reasonCode:
                                    "DEADLINE_EXCEEDED",
                            },
                        );

                await reportResult(
                    "EXPIRED_BEFORE_PICKUP",

                    cancelled,
                );
            },
        );

        return;
    }


    // Stage 2: Complete pickup.

    scheduler.scheduleAt(

        pickupTime,

        "FOOD_PICKED_UP",

        async () => {

            const current = getCurrentAssignment(
                environment,

                assignment.id,
            );

            if (
                !isCurrentAssignment(
                    current,
                    assignment,
                )
            ) {

                await reportResult(
                    "STALE_EVENT",
                    current,
                );

                return;
            }


            const pickedUp =
                await assignmentService
                    .fulfillAssignment(
                        current.id,

                        {
                            action: "PICKUP",

                            input: {
                                expectedVersion:
                                    current.version,
                            },
                        },
                    );


            // Stage 3: Begin transportation.

            scheduler.scheduleAt(

                clock.now(),

                "TRANSIT_STARTED",

                async () => {

                    const latest =
                        getCurrentAssignment(
                            environment,

                            pickedUp.id,
                        );

                    if (
                        !isCurrentAssignment(
                            latest,
                            pickedUp,
                        )
                    ) {

                        await reportResult(
                            "STALE_EVENT",
                            latest,
                        );

                        return;
                    }


                    const inTransit =
                        await assignmentService
                            .fulfillAssignment(
                                latest.id,

                                {
                                    action: "START_TRANSIT",

                                    input: {
                                        expectedVersion:
                                            latest.version,
                                    },
                                },
                            );


                    // Stage 4: Complete delivery.

                    scheduler.scheduleAt(

                        deliveryTime,

                        "DELIVERY_COMPLETED",

                        async () => {

                            const activeAssignment =
                                getCurrentAssignment(
                                    environment,

                                    inTransit.id,
                                );

                            if (
                                !isCurrentAssignment(
                                    activeAssignment,
                                    inTransit,
                                )
                            ) {

                                await reportResult(
                                    "STALE_EVENT",

                                    activeAssignment,
                                );

                                return;
                            }


                            const delivered =
                                await assignmentService
                                    .fulfillAssignment(
                                        activeAssignment.id,

                                        {
                                            action: "DELIVER",

                                            input: {
                                                expectedVersion:
                                                    activeAssignment.version,
                                            },
                                        },
                                    );


                            updateSimulatedVolunteerLocation(
                                environment,

                                delivered,
                            );


                            await reportResult(
                                "DELIVERED",

                                delivered,
                            );
                        },
                    );
                },
            );
        },
    );
}