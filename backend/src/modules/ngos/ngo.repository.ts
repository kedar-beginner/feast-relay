import type {
  Ngo,
  NgoStatus,
} from "./ngo.types.js";

export interface NgoRepository {
  create(ngo: Ngo): Promise<Ngo>;

  findAll(): Promise<Ngo[]>;

  findById(id: string): Promise<Ngo | null>;

  findActive(): Promise<Ngo[]>;

  updateStatus(
    id: string,
    status: NgoStatus,
  ): Promise<Ngo | null>;
}

export class InMemoryNgoRepository
  implements NgoRepository
{
  private ngos = new Map<string, Ngo>();

  async create(ngo: Ngo): Promise<Ngo> {
    this.ngos.set(ngo.id, structuredClone(ngo));

    return structuredClone(ngo);
  }

  async findAll(): Promise<Ngo[]> {
    return Array.from(this.ngos.values()).map(
      (ngo) => structuredClone(ngo),
    );
  }

  async findById(id: string): Promise<Ngo | null> {
    const ngo = this.ngos.get(id);

    return ngo ? structuredClone(ngo) : null;
  }

  async findActive(): Promise<Ngo[]> {
    return Array.from(this.ngos.values())
      .filter((ngo) => ngo.status === "ACTIVE")
      .map((ngo) => structuredClone(ngo));
  }

  async updateStatus(
    id: string,
    status: NgoStatus,
  ): Promise<Ngo | null> {
    const ngo = this.ngos.get(id);

    if (!ngo) {
      return null;
    }

    const updatedNgo: Ngo = {
      ...ngo,
      status,
      updatedAt: new Date().toISOString(),
    };

    this.ngos.set(id, updatedNgo);

    return structuredClone(updatedNgo);
  }
}