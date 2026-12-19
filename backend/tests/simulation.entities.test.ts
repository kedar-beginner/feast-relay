import test from "node:test";

import assert from "node:assert/strict";

import {
    generateSimulationEntities,
    generateDonations,
    generateVolunteers,
    generateNgos,
} from "../src/simulation/simulation.entities.js";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";


test(
    "generated entity counts should match configuration",
    () => {

        const config = getSimulationScenario("normal");

        const entities =
            generateSimulationEntities(config);

        assert.equal(
            entities.donations.length,
            config.donationCount,
        );

        assert.equal(
            entities.volunteers.length,
            config.volunteerCount,
        );

        assert.equal(
            entities.ngos.length,
            config.ngoCount,
        );
    },
);


test(
    "identical configurations should generate identical workloads",
    () => {

        const config = getSimulationScenario("normal");

        const first =
            generateSimulationEntities(config);

        const second =
            generateSimulationEntities(config);

        assert.deepEqual(first, second);
    },
);


test(
    "different seeds should change generated workload",
    () => {

        const firstConfig =
            getSimulationScenario("normal");

        const secondConfig =
            getSimulationScenario("normal");

        secondConfig.seed = 999;

        assert.notDeepEqual(
            generateSimulationEntities(firstConfig),

            generateSimulationEntities(secondConfig),
        );
    },
);


test(
    "all entity IDs should be unique",
    () => {

        const config = getSimulationScenario("festive");

        const entities =
            generateSimulationEntities(config);

        const ids = [
            ...entities.donations,

            ...entities.volunteers,

            ...entities.ngos,
        ].map(
            (entity) => entity.id,
        );

        assert.equal(
            new Set(ids).size,
            ids.length,
        );
    },
);


test(
    "donations should be sorted by arrival time",
    () => {

        const donations = generateDonations(
            getSimulationScenario("festive"),
        );

        for (
            let index = 1;

            index < donations.length;

            index++
        ) {

            const previous = donations[index - 1]!;

            const current = donations[index]!;

            assert.ok(
                Date.parse(previous.createdAt) <=
                Date.parse(current.createdAt),
            );
        }
    },
);


test(
    "donation timestamps should respect simulation constraints",
    () => {

        const config = getSimulationScenario("normal");

        const donations = generateDonations(config);

        const start = Date.parse(config.startTime);

        const end =
            start +
            config.simulationDurationMinutes * 60000;

        for (const donation of donations) {

            const createdAt =
                Date.parse(donation.createdAt);

            const pickup =
                Date.parse(donation.pickupAvailableAt);

            const deadline =
                Date.parse(donation.deliveryDeadline);

            assert.ok(createdAt >= start);

            assert.ok(createdAt < end);

            assert.ok(pickup >= createdAt);

            assert.ok(deadline > pickup);

            const windowMinutes =
                (deadline - createdAt) / 60000;

            assert.ok(
                windowMinutes >=
                    config.deliveryWindowMinutes.min,
            );

            assert.ok(
                windowMinutes <=
                    config.deliveryWindowMinutes.max,
            );
        }
    },
);


test(
    "donations should respect quantity constraints",
    () => {

        const config = getSimulationScenario("normal");

        for (const donation of generateDonations(config)) {

            assert.ok(
                donation.quantity >=
                    config.donationQuantity.min,
            );

            assert.ok(
                donation.quantity <=
                    config.donationQuantity.max,
            );

            assert.equal(
                donation.status,
                "AVAILABLE",
            );
        }
    },
);


test(
    "volunteers should respect capacity constraints",
    () => {

        const config = getSimulationScenario("normal");

        for (
            const volunteer of generateVolunteers(config)
        ) {

            assert.ok(
                volunteer.capacity >=
                    config.volunteerCapacity.min,
            );

            assert.ok(
                volunteer.capacity <=
                    config.volunteerCapacity.max,
            );

            assert.equal(
                volunteer.status,
                "AVAILABLE",
            );
        }
    },
);


test(
    "NGOs should start with empty reservations",
    () => {

        const config = getSimulationScenario("normal");

        for (const ngo of generateNgos(config)) {

            assert.equal(ngo.status, "ACTIVE");

            assert.equal(ngo.reservedCapacity, 0);

            assert.equal(ngo.receivedQuantity, 0);

            assert.ok(
                ngo.acceptedFoodTypes.length > 0,
            );

            assert.ok(
                ngo.totalCapacity >=
                    config.ngoCapacity.min,
            );

            assert.ok(
                ngo.totalCapacity <=
                    config.ngoCapacity.max,
            );
        }
    },
);


test(
    "changing donation count should preserve volunteers and NGOs",
    () => {

        const first = getSimulationScenario("normal");

        const second = getSimulationScenario("normal");

        second.donationCount = 500;

        const firstEntities =
            generateSimulationEntities(first);

        const secondEntities =
            generateSimulationEntities(second);

        assert.deepEqual(
            firstEntities.volunteers,

            secondEntities.volunteers,
        );

        assert.deepEqual(
            firstEntities.ngos,

            secondEntities.ngos,
        );
    },
);


test(
    "changing volunteer count should preserve donations and NGOs",
    () => {

        const first = getSimulationScenario("normal");

        const second = getSimulationScenario("normal");

        second.volunteerCount = 200;

        const firstEntities =
            generateSimulationEntities(first);

        const secondEntities =
            generateSimulationEntities(second);

        assert.deepEqual(
            firstEntities.donations,

            secondEntities.donations,
        );

        assert.deepEqual(
            firstEntities.ngos,

            secondEntities.ngos,
        );
    },
);


test(
    "entity generation should not mutate configuration",
    () => {

        const config = getSimulationScenario("normal");

        const before = structuredClone(config);

        generateSimulationEntities(config);

        assert.deepEqual(config, before);
    },
);