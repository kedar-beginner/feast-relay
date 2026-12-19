import type {
    Donation,
} from "../modules/donations/donation.types.js";

import type {
    Assignment,
} from "../modules/assignments/assignment.types.js";

import {
    findBestRescuePlans,
} from "../modules/matching/matching.engine.js";

import type {
    SimulationEnvironment,
} from "./simulation.environment.js";


type MatchingResult =
    ReturnType<typeof findBestRescuePlans>;


export type SimulationDispatchResult =

    | {
        readonly outcome: "ASSIGNED";

        readonly donationId: string;

        readonly assignment: Assignment;

        readonly matchingOutcome:
            MatchingResult["outcome"];

        readonly evaluatedAt: string;
    }

    | {
        readonly outcome:
            | "NO_MATCH"
            | "FALLBACK_ONLY";

        readonly donationId: string;

        readonly assignment: null;

        readonly matchingOutcome:
            MatchingResult["outcome"];

        readonly evaluatedAt: string;
    };


export function registerSimulationDonation(
    environment: SimulationEnvironment,

    donation: Donation,
): void {

    const arrivalTime =
        Date.parse(donation.createdAt);

    if (
        !Number.isFinite(arrivalTime) ||
        arrivalTime !== environment.clock.now()
    ) {

        throw new Error(
            "Donation arrival time does not match simulation clock",
        );
    }

    if (donation.status !== "AVAILABLE") {

        throw new Error(
            "Simulation donation must initially be available",
        );
    }

    environment.database.transaction(
        (draft) => {

            if (
                draft.donations.has(
                    donation.id,
                )
            ) {

                throw new Error(
                    `Duplicate simulation donation: ${donation.id}`,
                );
            }

            draft.donations.set(
                donation.id,

                structuredClone(donation),
            );
        },
    );
}


export async function dispatchSimulationDonation(
    environment: SimulationEnvironment,

    donationId: string,
): Promise<SimulationDispatchResult> {

    const state = environment.database.tables;

    const currentTime =
        environment.clock.nowISO();

    const donation =
        state.donations.get(donationId);

    if (!donation) {

        throw new Error(
            `Simulation donation not found: ${donationId}`,
        );
    }

    if (donation.status !== "AVAILABLE") {

        throw new Error(
            "Simulation donation is not available for dispatch",
        );
    }


    const volunteers =
        Array.from(state.volunteers.values())
            .filter(
                (volunteer) =>
                    volunteer.status === "AVAILABLE",
            );


    const ngos =
        Array.from(state.ngos.values())
            .filter(
                (ngo) =>
                    ngo.status === "ACTIVE",
            )
            .map(
                (ngo) => ({

                    ...ngo,

                    remainingCapacity:
                        ngo.totalCapacity -
                        ngo.reservedCapacity -
                        ngo.receivedQuantity,
                }),
            );


    const matchingResult =
        findBestRescuePlans({

            donation,

            volunteers,

            ngos,

            currentTime,

            topK: 1,
        });


    const candidate =
        matchingResult.recommendations[0];


    if (!candidate) {

        return {

            outcome: "NO_MATCH",

            donationId,

            assignment: null,

            matchingOutcome:
                matchingResult.outcome,

            evaluatedAt: currentTime,
        };
    }


    if (candidate.score.tier !== "PREFERRED") {

        return {

            outcome: "FALLBACK_ONLY",

            donationId,

            assignment: null,

            matchingOutcome:
                matchingResult.outcome,

            evaluatedAt: currentTime,
        };
    }


    const assignment =
        await environment.assignmentService
            .createAssignment({

                donationId,

                volunteerId:
                    candidate.volunteerId,

                ngoId:
                    candidate.ngoId,
            });


    return {

        outcome: "ASSIGNED",

        donationId,

        assignment,

        matchingOutcome:
            matchingResult.outcome,

        evaluatedAt: currentTime,
    };
}


export type DispatchResultHandler = (
    result: SimulationDispatchResult,
) => void | Promise<void>;


export function scheduleDonationArrivals(
    environment: SimulationEnvironment,

    onDispatch: DispatchResultHandler,
): void {

    const {
        workload,
        scheduler,
    } = environment;


    for (
        const donation of
        workload.entities.donations
    ) {

        const arrivalTime =
            Date.parse(donation.createdAt);


        scheduler.scheduleAt(

            arrivalTime,

            "DONATION_ARRIVED",

            () => {

                registerSimulationDonation(
                    environment,

                    donation,
                );


                scheduler.scheduleAfter(

                    0,

                    "DISPATCH",

                    async () => {

                        const result =
                            await dispatchSimulationDonation(
                                environment,

                                donation.id,
                            );

                        await onDispatch(result);
                    },
                );
            },
        );
    }
}