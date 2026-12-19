import {
    InMemoryDatabase,
} from "../database/in-memory.database.js";

import {
    InMemoryAssignmentRepository,
} from "../modules/assignments/assignment.repository.js";

import {
    AssignmentService,
} from "../modules/assignments/assignment.service.js";

import {
    InMemoryRecoveryEventRepository,
} from "../modules/analytics/recovery-event.repository.js";

import {
    SimulationClock,
} from "./simulation.clock.js";

import {
    SimulationScheduler,
} from "./simulation.scheduler.js";

import {
    cloneSimulationWorkload,
} from "./simulation.workload.js";

import type {
    SimulationWorkload,
} from "./simulation.workload.js";

import {
    RecoveryService,
} from "../modules/recovery/recovery.service.js";

import {
    RecoveryEventRecorder,
} from "../modules/analytics/recovery-event.recorder.js";


export interface SimulationEnvironment {

    readonly workload: SimulationWorkload;

    readonly database: InMemoryDatabase;

    readonly clock: SimulationClock;

    readonly scheduler: SimulationScheduler;

    readonly assignmentRepository:
    InMemoryAssignmentRepository;

    readonly assignmentService:
    AssignmentService;

    readonly eventRepository:
    InMemoryRecoveryEventRepository;

    readonly recoveryService: RecoveryService;
}


export function createSimulationEnvironment(
    input: SimulationWorkload,
): SimulationEnvironment {

    const workload =
        cloneSimulationWorkload(input);


    const database = new InMemoryDatabase();


    const clock = new SimulationClock(
        workload.config.startTime,
    );


    const scheduler = new SimulationScheduler(
        clock,
    );


    const assignmentRepository =
        new InMemoryAssignmentRepository(
            database,
        );


    const eventRepository =
        new InMemoryRecoveryEventRepository();

    const eventRecorder =
        new RecoveryEventRecorder(
            eventRepository,

            () => clock.nowISO(),
        );


    const recoveryService =
        new RecoveryService(
            assignmentRepository,

            () => clock.nowISO(),

            eventRecorder,
        );


    const assignmentService =
        new AssignmentService(
            assignmentRepository,

            () => clock.nowISO(),
        );


    database.transaction((draft) => {

        for (
            const volunteer of
            workload.entities.volunteers
        ) {

            if (
                draft.volunteers.has(
                    volunteer.id,
                )
            ) {
                throw new Error(
                    `Duplicate simulation volunteer: ${volunteer.id}`,
                );
            }

            draft.volunteers.set(
                volunteer.id,

                structuredClone(volunteer),
            );
        }


        for (
            const ngo of
            workload.entities.ngos
        ) {

            if (draft.ngos.has(ngo.id)) {

                throw new Error(
                    `Duplicate simulation NGO: ${ngo.id}`,
                );
            }

            draft.ngos.set(
                ngo.id,

                structuredClone(ngo),
            );
        }
    });


    return {

        workload,

        database,

        clock,

        scheduler,

        assignmentRepository,

        assignmentService,

        eventRepository,

        recoveryService,
    };
}