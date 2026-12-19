import { z } from "zod";


export const recoveryParamsSchema = z.strictObject({
    id: z.uuid(),
});


export const recoveryBodySchema = z.strictObject({});


export const recoveryQuerySchema = z.strictObject({});