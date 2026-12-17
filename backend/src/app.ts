import express from "express";

import donationRoutes from
    "./modules/donations/donation.routes.js";

const app = express();

app.use(express.json());

app.get("/api/health", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "FeastRelay API is running",
        version: "0.1.0"
    });
});

app.use("/api/v1/donations", donationRoutes);

export default app;