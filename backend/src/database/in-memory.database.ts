import type {
  DatabaseState,
  TransactionOperation,
} from "./database.types.js";

function createEmptyState(): DatabaseState {
  return {
    donations: new Map(),

    volunteers: new Map(),

    ngos: new Map(),

    assignments: new Map(),

    assignmentIdempotency: new Map(),
  };
}

export class InMemoryDatabase {
  private state: DatabaseState =
    createEmptyState();

  private transactionActive = false;

  private revision = 0;

  get currentRevision(): number {
    return this.revision;
  }

  get isTransactionActive(): boolean {
    return this.transactionActive;
  }

  get tables(): DatabaseState {
    if (this.transactionActive) {
      throw new Error(
        "Use the transaction draft while a transaction is active",
      );
    }

    return this.state;
  }

  snapshot(): DatabaseState {
    return structuredClone(this.state);
  }

  transaction<T>(
    operation: TransactionOperation<T>,
  ): T {
    if (this.transactionActive) {
      throw new Error(
        "Nested transactions are not supported",
      );
    }

    this.transactionActive = true;

    try {
      const draft = structuredClone(
        this.state,
      );

      const result = operation(draft);

      if (
        result !== null &&
        (
          typeof result === "object" ||
          typeof result === "function"
        ) &&
        "then" in result &&
        typeof result.then === "function"
      ) {
        throw new Error(
          "Transaction operations must be synchronous",
        );
      }

      const committedState =
        structuredClone(draft);

      const returnedResult =
        structuredClone(result);

      this.state = committedState;

      this.revision++;

      return returnedResult;
    } finally {
      this.transactionActive = false;
    }
  }
}