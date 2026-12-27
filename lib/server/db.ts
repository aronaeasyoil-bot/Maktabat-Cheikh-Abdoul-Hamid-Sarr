import "server-only";
import type { Pool as PgPool } from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { SCHEMA } from "./schema.ts";
import { unseal } from "./seal.ts";
import { createHash } from "node:crypto";
import { dress } from "../covers.ts";
import { inOrder, organize } from "../folders.ts";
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
    // Tables déjà à jour : une seule petite lecture au démarrage du serveur.
    const version = createHash("sha256").update(`${SCHEMA}covers-1`).digest("hex").slice(0, 16);
    const known = await out.query("select value from settings where key='schema'").catch(() => []);
    if (known[0]?.value !== version) await out.tx(async (q) => {
      await q("select pg_advisory_xact_lock(7412026)");
      for (const s of SCHEMA.split(";").map((x) => x.trim()).filter(Boolean)) await q(s);
      await seed(q);
      await regroup(q);
      await redress(q);
      await q("insert into settings (key,value) values ('schema',$1) on conflict (key) do update set value=excluded.value", [version]);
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
    await out.tx(async (q) => { await seed(q); await regroup(q); await redress(q); });
  }
  return out;
}

export async function bundledCatalog(): Promise<{ collections: Collection[]; media: Media[]; sources: Record<string, Source>; skipped: string[] }> {
  const raw = JSON.parse(await readFile(path.join(process.cwd(), "server", "catalog.json"), "utf8"));
  const open = (s: string, empty: string) => JSON.parse(process.env.CATALOG_KEY ? unseal(s) : empty);
  const cat = organize<Media>(raw.collections, raw.media), covers = dress(cat.collections, displayed(cat.collections, cat.media));
  for (const c of cat.collections) c.cover = covers.collections.get(c.id) ?? c.cover;
  for (const m of cat.media) m.cover = covers.media.get(m.id) ?? m.cover;
  return { ...raw, ...cat, sources: open(raw.sources, "{}"), skipped: open(raw.skipped, "[]") };
}

/** Une seule fois : range un catalogue déjà en base dans les grands dossiers. Aucun média n'est supprimé. */
async function regroup(q: Query) {
  if ((await q("select 1 from settings where key='folders'")).length) return;
  const old = await q<Collection>('select id,title,category,cover,sort as "order" from collections order by sort');
  const rows = await q<{ id: string; title: string; collection: string; category: Media["category"]; part: string }>("select id,title,collection_id as collection,category,part from media order by collection_id,sort");
  if (!rows.some((m) => m.part)) {
    const { collections, media } = organize(old, rows);
    await q(`insert into collections (id,title,category,cover,sort) select id,title,category,cover,"order" from jsonb_to_recordset($1::jsonb) as c(id text,title text,category text,cover text,"order" int)
      on conflict (id) do update set title=excluded.title,category=excluded.category`, [JSON.stringify(collections)]);
    await q(`update media m set collection_id=x.collection,category=x.category,part=x.part from jsonb_to_recordset($1::jsonb) as x(id text,collection text,category text,part text) where m.id=x.id`, [JSON.stringify(media)]);
    const kept = new Set(collections.map((c) => c.id));
    await q("delete from collections c where id=any($1::text[]) and not exists (select 1 from media where collection_id=c.id)", [old.map((c) => c.id).filter((id) => !kept.has(id))]);
  }
  await q("insert into settings (key,value) values ('folders','1') on conflict (key) do nothing");
}

const displayed = <M extends Pick<Media, "collection" | "kind" | "order" | "title" | "part">>(collections: Collection[], media: M[]) => {
  const rank = new Map(collections.map((c, i) => [c.id, i])), key = (m: M) => ({ part: m.part ?? "", kind: m.kind, order: m.order, title: m.title });
  return [...media].sort((a, b) => (rank.get(a.collection) ?? 0) - (rank.get(b.collection) ?? 0) || inOrder(key(a), key(b)));
};
/** Une seule fois : répartit les photos du site. Les pochettes choisies à la main (autres images) ne changent pas. */
async function redress(q: Query) {
  if ((await q("select 1 from settings where key='covers'")).length) return;
  const collections = await q<Collection>('select id,title,category,cover,sort as "order" from collections order by sort');
  const media = await q<Media>('select id,kind,title,collection_id as collection,part,category,sort as "order",cover from media');
  const covers = dress(collections, displayed(collections, media));
  for (const [table, map] of [["collections", covers.collections], ["media", covers.media]] as const)
    await q(`update ${table} t set cover=x.cover from jsonb_to_recordset($1::jsonb) as x(id text,cover text) where t.id=x.id`, [JSON.stringify([...map].map(([id, cover]) => ({ id, cover })))]);
  await q("insert into settings (key,value) values ('covers','1') on conflict (key) do nothing");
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
  await q(`insert into media (id,kind,title,collection_id,part,category,sort,duration,bytes,mime,ext,cover,status,added_at,source)
    select id,kind,title,collection,coalesce(part,''),category,"order",duration,bytes,mime,ext,cover,status,"addedAt",source
    from jsonb_to_recordset($1::jsonb) as m(id text,kind text,title text,collection text,part text,category text,"order" int,duration int,bytes bigint,
      mime text,ext text,cover text,status text,"addedAt" date,source jsonb) on conflict (id) do nothing`,
    [JSON.stringify(media.map((m) => ({ ...m, source: sources[m.id] })))]);
}
