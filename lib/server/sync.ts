import "server-only";
import { buildCatalog, extOf, isMedia, type Probed } from "../catalog-build.ts";
import { crawl, driveSize, pool, probeDrive } from "../drive.ts";
import { organize } from "../folders.ts";
import { refreshCatalog } from "./catalog.ts";
import { ApiError, db, insertMedia, query } from "./db.ts";

const PROBE = new Set(["mp3", "wav", "m4a", "mp4", "3gp", "3gpp"]);

/** Ajoute les nouveaux fichiers Drive, signale les disparus ; ne supprime et n'écrase jamais rien. */
export async function syncDrive(budgetMs = 40_000) {
  const t0 = Date.now();
  if (!process.env.DRIVE_ROOT_FOLDER_ID) throw new ApiError(503, "drive_unconfigured");
  const [run] = await query<{ id: number }>("insert into sync_runs default values returning id");
  try {
    const entries = await crawl(process.env.DRIVE_ROOT_FOLDER_ID);
    const files = entries.filter((e) => !e.folder && isMedia(e.name));
    const known = await query<{ id: string; ref: string; drive: string | null; missing: boolean; bytes: string }>("select id,bytes,source->>'ref' as ref,source->>'drive' as drive,missing from media");
    const driveIds = new Map(known.map((k) => [k.drive ?? (k.ref.startsWith("drive:") ? k.ref.slice(6) : ""), k]));
    driveIds.delete("");
    const [ig] = await query<{ value: string }>("select value from settings where key='sync_ignored'");
    const ignored = new Set<string>(ig ? JSON.parse(ig.value) : []);
    const fresh = files.filter((f) => !driveIds.has(f.id) && !ignored.has(f.id));
    const probes: Record<string, Probed> = {};
    await pool(fresh, 8, async (f) => {
      if (Date.now() - t0 > budgetMs) return;
      const ext = extOf(f.name);
      try { probes[f.id] = PROBE.has(ext) ? await probeDrive(f.id, ext) : { bytes: await driveSize(f.id) }; } catch (e) { probes[f.id] = { error: String(e) }; }
    });
    const ready = fresh.filter((f) => probes[f.id]);
    const sizes = new Set(known.map((k) => Number(k.bytes))); // même taille à l'octet près : copie d'un média déjà présent
    const cat = buildCatalog(ready.filter((f) => !sizes.has(probes[f.id].bytes ?? 0)), probes, () => new Date().toISOString().slice(0, 10));
    cat.collections = organize(cat.collections, cat.media).collections;
    const here = new Set(files.map((f) => f.id));
    // Une lecture anormalement courte ne doit pas masquer le catalogue.
    const trusted = files.length > driveIds.size / 2;
    const gone = trusted ? [...driveIds].filter(([d, k]) => !here.has(d) && !k.missing && k.ref.startsWith("drive:")).map(([, k]) => k.id) : [];
    const back = [...driveIds].filter(([d, k]) => here.has(d) && k.missing).map(([, k]) => k.id);
    const added = new Set(Object.values(cat.sources).map((s) => s.ref.slice(6)));
    // Doublons et fichiers vides : inutile de les relire à chaque passage.
    ready.forEach((f) => { if (!added.has(f.id) && !/time|network|fetch|drive_file_(4(?!16)|5)/i.test(probes[f.id].error ?? "")) ignored.add(f.id); });
    await (await db()).tx(async (q) => {
      for (const c of cat.collections) await q("insert into collections (id,title,category,cover,sort) values ($1,$2,$3,$4,(select coalesce(max(sort),0)+1 from collections)) on conflict (id) do nothing", [c.id, c.title, c.category, c.cover]);
      if (cat.media.length) await insertMedia(q, cat.media, cat.sources);
      if (gone.length) await q("update media set missing=true where id=any($1::text[])", [gone]);
      if (back.length) await q("update media set missing=false where id=any($1::text[])", [back]);
      await q("insert into settings (key,value) values ('sync_ignored',$1) on conflict (key) do update set value=excluded.value", [JSON.stringify([...ignored])]);
    });
    const result = { added: cat.media.length, updated: back.length, missing: gone.length, remaining: fresh.length - ready.length };
    await query("update sync_runs set finished_at=now(),added=$2,updated=$3,missing=$4,remaining=$5 where id=$1", [run.id, result.added, result.updated, result.missing, result.remaining]);
    refreshCatalog();
    return result;
  } catch (e) {
    await query("update sync_runs set finished_at=now(),error=$2 where id=$1", [run.id, e instanceof Error ? e.message.slice(0, 200) : "error"]);
    throw new ApiError(502, "drive_unavailable");
  }
}
