import { AppError } from "../errors/AppError.js";
import { database } from "./database.instance.js";
import { recoveryEventRepository as events } from "../modules/analytics/recovery-event.instance.js";

export type Rows = Map<string, string>;
export interface Store {
  revision(): Promise<number>;
  read(): Promise<Rows>;
  write(expected: number, changes: Map<string, string | null>): Promise<void>;
}
function capture(): Rows {
  const rows: Rows = new Map();
  for (const [kind, table] of Object.entries(database.tables)) {
    for (const [id, value] of table as Map<string, unknown>) {
      rows.set(kind + "#" + id, JSON.stringify(value));
    }
  }
  for (const event of events.findAll())
    rows.set("events#" + event.id, JSON.stringify(event));
  if (events.droppedCount())
    rows.set("meta#dropped", String(events.droppedCount()));
  return rows;
}
function restore(rows: Rows) {
  const state = database.tables;
  for (const table of Object.values(state)) table.clear();
  const history = [];
  for (const [key, body] of rows) {
    if (key === "meta#dropped") continue;
    const sep = key.indexOf("#"),
      name = key.slice(0, sep),
      id = key.slice(sep + 1);
    const entry = JSON.parse(body);
    if (
      sep < 1 ||
      !id ||
      !entry ||
      typeof entry !== "object" ||
      (name !== "assignmentIdempotency" && entry.id !== id)
    )
      throw Error("Invalid stored record");
    if (name === "events") history.push(entry);
    else if (Object.hasOwn(state, name))
      state[name as keyof typeof state].set(id, entry);
    else throw Error("Unknown collection");
  }
  events.restore(history, Number(rows.get("meta#dropped") ?? 0));
}

// One coordinator for HTTP service calls and scheduled jobs. Nested domain
// operations keep the existing synchronous draft semantics.
export class Coordinator {
  private tail = Promise.resolve();
  private version = -1;
  private saved: Rows = new Map();
  constructor(private store: Store) {}
  run<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.tail.then(() => this.execute(operation));
    this.tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  private async execute<T>(operation: () => Promise<T>): Promise<T> {
    try {
      const rev = await this.store.revision();
      if (rev !== this.version) {
        const rows = await this.store.read();
        if ((await this.store.revision()) !== rev)
          throw Error("Concurrent change while reading");
        if (rev === 0 && rows.size) throw Error("Missing revision");
        restore(rows);
        this.saved = rows;
        this.version = rev;
      }
    } catch (error) {
      this.version = -1;
      console.error(
        "Storage read failed",
        error instanceof Error ? error.name : "unknown",
      );
      throw new AppError("Storage unavailable. Refresh before retrying.", 503);
    }
    let result!: T;
    let expiry: AppError | undefined;
    try {
      result = await operation();
    } catch (error) {
      // Existing reviewDonation intentionally records EXPIRED before returning 409.
      if (
        error instanceof AppError &&
        error.statusCode === 409 &&
        error.message === "Donation deadline has already passed"
      )
        expiry = error;
      else {
        restore(this.saved);
        throw error;
      }
    }
    try {
      const after = capture();
      const delta = new Map<string, string | null>();
      for (const [k, v] of after) if (this.saved.get(k) !== v) delta.set(k, v);
      for (const k of this.saved.keys()) if (!after.has(k)) delta.set(k, null);
      if (delta.size > 99) throw Error("Too many records for one transaction");
      if (delta.size) {
        await this.store.write(this.version, delta);
        this.saved = after;
        this.version++;
      }
    } catch (error) {
      restore(this.saved);
      this.version = -1; // a lost response can mean the commit actually succeeded
      console.error(
        "Storage write unconfirmed",
        error instanceof Error ? error.name : "unknown",
      );
      throw new AppError("Write unconfirmed. Refresh before retrying.", 503);
    }
    if (expiry) throw expiry;
    return result;
  }
}
let coordinator: Coordinator | undefined;
export async function startStorage() {
  const mode = process.env.STORAGE_DRIVER ?? "memory";
  if (mode === "memory") return;
  if (mode !== "dynamodb") throw Error("Invalid STORAGE_DRIVER");
  const { openStore } = await import("./dynamo-store.js");
  const instance = new Coordinator(openStore());
  await instance.run(async () => undefined);
  coordinator = instance;
}

// Only decorate the asynchronous entry points injected into controllers.
// Service-to-service calls use the original instances and cannot deadlock.
export function guarded<T extends object>(service: T): T {
  return new Proxy(service, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const invoke = () => Reflect.apply(value, target, args);
        return coordinator ? coordinator.run(invoke) : invoke();
      };
    },
  });
}
