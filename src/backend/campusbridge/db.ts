// Database access for CampusBridge.
//
// One tiny interface, two engines:
//   - DATABASE_URL set  → real PostgreSQL through `pg` (docker compose, prod).
//   - otherwise         → PGlite, PostgreSQL compiled to WASM, running in-process
//                         and persisted under .data/campusbridge-db. This is what
//                         makes `npm run campusbridge` work on a clean laptop with
//                         no database installed, and what the tests use (in memory).
//
// Both speak the same SQL with $1 placeholders, so services never branch on engine.

import path from "node:path";
import { SCHEMA_SQL } from "./schema";

export type Row = Record<string, unknown>;

export interface Db {
  kind: "postgres" | "pglite";
  query<T = Row>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

interface DbGlobal {
  __cbDb?: Promise<Db>;
}
const g = globalThis as unknown as DbGlobal;

async function postgresDb(url: string): Promise<Db> {
  const pg = await import("pg");
  const Pool = (pg as unknown as { Pool?: typeof import("pg").Pool }).Pool ?? (pg as unknown as { default: typeof import("pg") }).default.Pool;
  const pool = new Pool({ connectionString: url, max: 10 });
  return {
    kind: "postgres",
    async query<T>(sql: string, params: readonly unknown[] = []) {
      const res = await pool.query(sql, params as unknown[]);
      return res.rows as T[];
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async close() {
      await pool.end();
    },
  };
}

async function pgliteDb(dataDir: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = dataDir === "memory://" ? new PGlite() : new PGlite(dataDir);
  await db.waitReady;
  return {
    kind: "pglite",
    async query<T>(sql: string, params: readonly unknown[] = []) {
      const res = await db.query(sql, params as unknown[]);
      return res.rows as T[];
    },
    async exec(sql: string) {
      await db.exec(sql);
    },
    async close() {
      await db.close();
    },
  };
}

export interface CreateDbOptions {
  url?: string;
  /** PGlite data directory, or "memory://". */
  dataDir?: string;
  /** Run the demo seed when the database is empty. Default true. */
  seed?: boolean;
}

export async function createDb(options: CreateDbOptions = {}): Promise<Db> {
  const url = options.url ?? process.env.DATABASE_URL;
  const dataDir =
    options.dataDir ??
    (process.env.CB_DB === "memory"
      ? "memory://"
      : process.env.CB_PGLITE_DIR || path.join(process.cwd(), ".data", "campusbridge-db"));

  const db = url ? await postgresDb(url) : await pgliteDb(dataDir);
  await db.exec(SCHEMA_SQL);
  if (options.seed !== false) {
    const { seedIfEmpty } = await import("./seed");
    await seedIfEmpty(db);
  }
  return db;
}

/** Process-wide database (survives Next.js dev hot reloads via globalThis). */
export function getDb(): Promise<Db> {
  if (!g.__cbDb) {
    g.__cbDb = createDb().catch((err) => {
      g.__cbDb = undefined;
      throw err;
    });
  }
  return g.__cbDb;
}

/** Tests inject their own in-memory database. */
export function setDb(db: Db | null): void {
  g.__cbDb = db ? Promise.resolve(db) : undefined;
}

/** pg/PGlite return Date for timestamptz; the API always speaks ISO strings. */
export function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}
