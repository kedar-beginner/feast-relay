import type { Request, Response } from "express";

import type { NgoService } from "./ngo.service.js";

import {
  createNgoSchema,
  updateNgoStatusSchema,
  ngoQuerySchema,
} from "./ngo.schema.js";

export class NgoController {
  constructor(
    private readonly ngoService: NgoService,
  ) {}

  createNgo = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const result = createNgoSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid NGO data",
        errors: result.error.issues,
      });

      return;
    }

    const ngo = await this.ngoService.createNgo(
      result.data,
    );

    res.status(201).json({
      success: true,
      message: "NGO registered successfully",
      data: ngo,
    });
  };

  getAllNgos = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const result = ngoQuerySchema.safeParse(req.query);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid query parameters",
        errors: result.error.issues,
      });

      return;
    }

    const ngos =
      result.data.available === "true"
        ? await this.ngoService.getAvailableNgos()
        : await this.ngoService.getAllNgos();

    res.status(200).json({
      success: true,
      count: ngos.length,
      data: ngos,
    });
  };

  getNgoById = async (
    req: Request<{ id: string }>,
    res: Response,
  ): Promise<void> => {
    const ngo = await this.ngoService.getNgoById(
      req.params.id,
    );

    res.status(200).json({
      success: true,
      data: ngo,
    });
  };

  updateStatus = async (
    req: Request<{ id: string }>,
    res: Response,
  ): Promise<void> => {
    const result = updateNgoStatusSchema.safeParse(
      req.body,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid NGO status",
        errors: result.error.issues,
      });

      return;
    }

    const ngo = await this.ngoService.updateStatus(
      req.params.id,
      result.data,
    );

    res.status(200).json({
      success: true,
      message: "NGO status updated successfully",
      data: ngo,
    });
  };
}