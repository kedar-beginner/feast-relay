import express from "express";

import donationRoutes from
    "./modules/donations/donation.routes.js";

import volunteerRoutes from
    "./modules/volunteers/volunteer.routes.js";

import ngoRoutes from
    "./modules/ngos/ngo.routes.js";

import { errorHandler } from
    "./middleware/errorHandler.js";

import { notFound } from
    "./middleware/notFound.js";

import matchingRoutes from
    "./modules/matching/matching.routes.js";

import assignmentRoutes from 
    "./modules/assignments/assignment.routes.js";

import recoveryRoutes from 
    "./modules/recovery/recovery.routes.js";

import analyticsRoutes from 
    "./modules/analytics/analytics.routes.js";

const app = express();

app.use(express.json({
    limit: "100kb"
}));

app.get("/api/health", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "FeastRelay API is running",
        version: "0.1.0"
    });
});

app.use("/api/v1/donations", donationRoutes);

app.use(
    "/api/v1/donations",
    matchingRoutes,
);

app.use("/api/v1/volunteers", volunteerRoutes);

app.use("/api/v1/ngos", ngoRoutes);

app.use(
  "/api/v1/assignments",
  assignmentRoutes,
);

app.use(
    "/api/v1/assignments",
    recoveryRoutes,
);

app.use(
    "/api/v1/analytics",

    analyticsRoutes,
);

app.use(notFound);

app.use(errorHandler);

export default app;