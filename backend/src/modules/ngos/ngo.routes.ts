import { guarded } from "../../database/durable.js";
import { Router } from "express";

import { NgoController } from "./ngo.controller.js";

import { NgoService } from "./ngo.service.js";

import {
  InMemoryNgoRepository,
} from "./ngo.repository.js";

import {
  database,
} from "../../database/database.instance.js";

const router = Router();

export const ngoRepository =
  new InMemoryNgoRepository(database);

export const ngoService =
  new NgoService(ngoRepository);

const ngoController =
  new NgoController(guarded(ngoService));

router.post("/", ngoController.createNgo);

router.get("/", ngoController.getAllNgos);

router.get("/:id", ngoController.getNgoById);

router.patch(
  "/:id/status",
  ngoController.updateStatus,
);

export default router;