import "server-only";
import type { Pool as PgPool } from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { SCHEMA } from "./schema.ts";
import { unseal } from "./seal.ts";
import type { Collection, Media, Source } from "../catalog-build.ts";

type Row = Record<string, any>;
export type Query = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;
type Db = { query: Query; tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T> };

export const hasDatabase = () => Boolean(process.env.DATABASE_URL || localDir());
/** Base Postgres embarquée, réservée au développement et aux tests. */
const localDir = () => (process.env.VERCEL ? undefined : process.env.MAKTABAT_PGLITE_DIR);

const store = globalThis as unknown as { __maktabatDb?: Promise<Db> };

export function db(): Promise<Db> {
  if (!hasDatabase()) throw new ApiError(503, "database_unavailable");
  store.__maktabatDb ??= connect().catch((e) => { store.__maktabatDb = undefined; throw e; });
  return store.__maktabatDb;
}
export const query: Query = async (sql, params) => (await db()).query(sql, params);

export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

async function connect(): Promise<Db> {
  let out: Db;
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const pool: PgPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000 });
    out = {
      query: async (sql, params) => (await pool.query(sql, params as any[])).rows as any,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const r = await fn(async (sql, params) => (await c.query(sql, params as any[])).rows as any);
          await c.query("commit");
          return r;
        } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
      },
    };
    await out.tx(async (q) => {
      await q("select pg_advisory_xact_lock(7412026)");
      for (const s of SCHEMA.split(";").map((x) => x.trim()).filter(Boolean)) await q(s);
      await seed(q);
    });
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("node:fs");
    const dir = localDir()!;
    mkdirSync(path.dirname(path.resolve(dir)), { recursive: true });
    const lite = new PGlite(dir);
    await lite.exec(SCHEMA);
    out = {
      query: async (sql, params) => (await lite.query(sql, params as any[])).rows as any,
      tx: (fn) => lite.transaction(async (t) => fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any)) as any,
    };
    await out.tx(seed);
  }
  return out;
}

export async function bundledCatalog(): Promise<{ collections: Collection[]; media: Media[]; sources: Record<string, Source>; skipped: string[] }> {
  const raw = JSON.parse(await readFile(path.join(process.cwd(), "server", "catalog.json"), "utf8"));
  const open = (s: string, empty: string) => JSON.parse(process.env.CATALOG_KEY ? unseal(s) : empty);
  return { ...raw, sources: open(raw.sources, "{}"), skipped: open(raw.skipped, "[]") };
}

/** Premier démarrage : la base reçoit le catalogue déjà analysé. */
async function seed(q: Query) {
  const [{ n }] = await q<{ n: number }>("select count(*)::int as n from media");
  if (n) return;
  const cat = await bundledCatalog();
  if (!Object.keys(cat.sources).length) throw new Error("CATALOG_KEY manquante : impossible d'initialiser le catalogue");
  await q(`insert into collections (id,title,category,cover,sort)
    select id,title,category,cover,"order" from jsonb_to_recordset($1::jsonb) as c(id text,title text,category text,cover text,"order" int)`,
    [JSON.stringify(cat.collections)]);
  await insertMedia(q, cat.media, cat.sources);
  // Doublons et fichiers vides déjà écartés : la synchronisation ne doit pas les rajouter.
  await q("insert into settings (key,value) values ('sync_ignored',$1) on conflict (key) do nothing", [JSON.stringify(cat.skipped)]);
}

export async function insertMedia(q: Query, media: Media[], sources: Record<string, Source>) {
  await q(`insert into media (id,kind,title,collection_id,category,sort,duration,bytes,mime,ext,cover,status,added_at,source)
    select id,kind,title,collection,category,"order",duration,bytes,mime,ext,cover,status,"addedAt",source
    from jsonb_to_recordset($1::jsonb) as m(id text,kind text,title text,collection text,category text,"order" int,duration int,bytes bigint,
      mime text,ext text,cover text,status text,"addedAt" date,source jsonb) on conflict (id) do nothing`,
    [JSON.stringify(media.map((m) => ({ ...m, source: sources[m.id] })))]);
}
