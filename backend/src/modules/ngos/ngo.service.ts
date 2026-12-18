import { randomUUID } from "node:crypto";

import { AppError } from "../../errors/AppError.js";

import type { NgoRepository } from "./ngo.repository.js";

import type {
  CreateNgoInput,
  UpdateNgoStatusInput,
} from "./ngo.schema.js";

import type {
  Ngo,
  NgoWithCapacity,
} from "./ngo.types.js";

export class NgoService {
  constructor(
    private readonly ngoRepository: NgoRepository,
  ) {}

  private withRemainingCapacity(
    ngo: Ngo,
  ): NgoWithCapacity {
    const remainingCapacity =
      ngo.totalCapacity -
      ngo.reservedCapacity -
      ngo.receivedQuantity;

    if (remainingCapacity < 0) {
      throw new AppError(
        "NGO capacity invariant violated",
        500,
      );
    }

    return {
      ...ngo,
      remainingCapacity,
    };
  }

  async createNgo(
    input: CreateNgoInput,
  ): Promise<NgoWithCapacity> {
    const now = new Date().toISOString();

    const ngo: Ngo = {
      ...input,

      id: randomUUID(),

      reservedCapacity: 0,
      receivedQuantity: 0,

      status: "ACTIVE",

      createdAt: now,
      updatedAt: now,
    };

    const createdNgo =
      await this.ngoRepository.create(ngo);

    return this.withRemainingCapacity(createdNgo);
  }

  async getAllNgos(): Promise<NgoWithCapacity[]> {
    const ngos = await this.ngoRepository.findAll();

    return ngos.map((ngo) =>
      this.withRemainingCapacity(ngo),
    );
  }

  async getNgoById(
    id: string,
  ): Promise<NgoWithCapacity> {
    const ngo = await this.ngoRepository.findById(id);

    if (!ngo) {
      throw new AppError("NGO not found", 404);
    }

    return this.withRemainingCapacity(ngo);
  }

  async getAvailableNgos(): Promise<NgoWithCapacity[]> {
    const ngos = await this.ngoRepository.findActive();

    return ngos
      .map((ngo) => this.withRemainingCapacity(ngo))
      .filter((ngo) => ngo.remainingCapacity > 0);
  }

  async updateStatus(
    id: string,
    input: UpdateNgoStatusInput,
  ): Promise<NgoWithCapacity> {
    const ngo = await this.ngoRepository.updateStatus(
      id,
      input.status,
    );

    if (!ngo) {
      throw new AppError("NGO not found", 404);
    }

    return this.withRemainingCapacity(ngo);
  }
}