import {
    InMemoryRecoveryEventRepository,
} from "./recovery-event.repository.js";

import {
    RecoveryEventRecorder,
} from "./recovery-event.recorder.js";


export const recoveryEventRepository =
    new InMemoryRecoveryEventRepository(
        10000,
    );


export const recoveryEventRecorder =
    new RecoveryEventRecorder(
        recoveryEventRepository,
    );