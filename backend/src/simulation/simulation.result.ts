export type SimulationMode =
    | "BASELINE"
    | "RECOVERY_ENABLED";


export interface SimulationResult {

    readonly scenario: string;

    readonly mode: SimulationMode;

    readonly seed: number;


    readonly workload: {

        readonly donations: number;

        readonly volunteers: number;

        readonly ngos: number;

        readonly totalMeals: number;

        readonly totalNgoCapacity: number;

        readonly configuredDisruptionProbability: number;
    };


    readonly dispatch: {

        readonly assigned: number;

        readonly unmatched: number;

        readonly fallbackOnly: number;
    };


    readonly responses: {

        readonly accepted: number;

        readonly rejected: number;

        readonly cancelled: number;

        readonly timedOut: number;

        readonly staleEvents: number;
    };

    readonly recovery: {

        readonly attempted: number;

        readonly successful: number;

        readonly noReplacement: number;

        readonly fallbackOnly: number;

        readonly skipped: number;

        readonly staleAssignments: number;

        readonly alreadyRecovered: number;

        readonly manualInterventions: number;

        readonly recoveredDeliveredDonations: number;

        readonly recoveredDeliveredMeals: number;

        readonly recoveredOnTimeMeals: number;
    };


    readonly deliveries: {

        readonly delivered: number;

        readonly onTimeDeliveries: number;

        readonly lateDeliveries: number;

        readonly expiredBeforePickup: number;

        readonly deliveredMeals: number;

        readonly onTimeMeals: number;

        readonly undeliveredMeals: number;
    };


    readonly metrics: {

        readonly donationDeliveryRatePercent: number;

        readonly mealDeliveryRatePercent: number;

        readonly onTimeMealRatePercent: number;

        readonly averageDeliveryMinutes: number | null;

        readonly averagePredictionErrorMinutes:
        number | null;

        readonly deliveriesPerVolunteer: number;
    };


    readonly resources: {

        readonly availableVolunteers: number;

        readonly offlineVolunteers: number;

        readonly occupiedVolunteers: number;

        readonly reservedNgoCapacity: number;

        readonly receivedNgoQuantity: number;
    };


    readonly execution: {

        readonly processedEvents: number;

        readonly pendingEvents: number;

        readonly simulatedMinutes: number;

        readonly executionTimeMs: number;
    };
}