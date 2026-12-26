/**
 * Copie les médias dans le stockage privé (R2) et convertit les anciens formats (WMA, AMR, WMV, AVI, FLV…).
 * Reprend là où il s'est arrêté. Ne modifie et ne supprime jamais les fichiers d'origine.
 * Usage : node --env-file=.env.local scripts/migrate-media.ts [--limit 10] [--convert-only]
 * ffmpeg doit être installé (ou son chemin donné dans FFMPEG) pour les conversions.
 */
import { spawnSync } from "node:child_process";
import { createWriteStream, openAsBlob } from "node:fs";
import { mkdtemp, open, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { driveUrl } from "../lib/drive.ts";
import { probe } from "../lib/probe.ts";
import { hasR2, presign } from "../lib/server/r2.ts";

type Item = { id: string; title: string; kind: "audio" | "video"; ext: string; mime: string; status: string; source: { ref: string; drive?: string } };
const arg = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1] ?? ""; };
const limit = Number(arg("--limit") ?? 1e9), only = process.argv.includes("--convert-only"), ffmpeg = process.env.FFMPEG || "ffmpeg";
if (!hasR2()) { console.error("Renseignez R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID et R2_SECRET_ACCESS_KEY."); process.exit(1); }

let query: (sql: string, p?: unknown[]) => Promise<any[]>, close: () => Promise<void>;
if (process.env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const c = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  query = async (s, p) => (await c.query(s, p as any[])).rows; close = () => c.end();
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const c = new PGlite(process.env.MAKTABAT_PGLITE_DIR!);
  query = async (s, p) => (await c.query(s, p as any[])).rows; close = () => c.close();
}
const items: Item[] = (await query(`select id,title,kind,ext,mime,status,source from media where not missing and source->>'ref' not like 'r2:%' ${only ? "and status='convert'" : ""} order by (status='convert') desc,id`)).slice(0, limit);
const canConvert = spawnSync(ffmpeg, ["-version"]).status === 0;
if (!canConvert) console.warn("ffmpeg introuvable : les anciens formats seront ignorés.");
const dir = await mkdtemp(path.join(os.tmpdir(), "maktabat-"));
let done = 0, failed = 0;

async function one(m: Item) {
  if (m.status === "convert" && !canConvert) return;
  const raw = path.join(dir, `${m.id}.in`);
  let file = raw, ext = m.ext, mime = m.mime;
  const out = path.join(dir, `${m.id}.${m.kind === "video" ? "mp4" : "mp3"}`);
  try {
    if (m.source.ref.startsWith("local:")) file = path.join("assets", "videos", `${m.source.ref.slice(6)}.mp4`);
    else {
      const r = await fetch(driveUrl(m.source.ref.slice(6)));
      if (!r.ok || !r.body || r.headers.get("content-type")?.includes("text/html")) throw new Error(`téléchargement ${r.status}`);
      await pipeline(Readable.fromWeb(r.body as never), createWriteStream(raw));
    }
    if (m.status === "convert") {
      const codec = m.kind === "video"
        ? ["-c:v", "libx264", "-preset", "medium", "-crf", "24", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart"]
        : ["-vn", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k"];
      const r = spawnSync(ffmpeg, ["-y", "-v", "error", "-threads", "2", "-i", file, ...codec, "-threads", "2", "-map_metadata", "-1", out], { maxBuffer: 1e7 });
      if (r.status !== 0) throw new Error(`conversion ${r.stderr?.toString().slice(0, 120)}`);
      file = out; ext = m.kind === "video" ? "mp4" : "mp3"; mime = m.kind === "video" ? "video/mp4" : "audio/mpeg";
    }
    const bytes = (await stat(file)).size, h = await open(file);
    let p;
    try { p = await probe(ext, async (s, e) => { const b = Buffer.alloc(Math.max(0, Math.min(e, bytes - 1) - s + 1)); await h.read(b, 0, b.length, s); return new Uint8Array(b); }, bytes); } finally { await h.close(); }
    if (!p.duration || !p.preview?.length) throw new Error("fichier illisible");
    const key = `media/${m.id}.${ext}`;
    const put = await fetch(presign("PUT", key, 3600), { method: "PUT", body: await openAsBlob(file), headers: { "content-type": mime } });
    if (!put.ok) throw new Error(`envoi ${put.status}`);
    const head = await fetch(presign("HEAD", key, 300), { method: "HEAD" });
    if (Number(head.headers.get("content-length")) !== bytes) throw new Error("copie incomplète");
    const source = { ref: `r2:${key}`, preview: p.preview, previewMode: p.previewMode, drive: m.source.drive ?? (m.source.ref.startsWith("drive:") ? m.source.ref.slice(6) : undefined) };
    await query("update media set source=$2,bytes=$3,mime=$4,ext=$5,duration=$6,status=case when status='convert' then 'ready' else status end where id=$1", [m.id, JSON.stringify(source), bytes, mime, ext, Math.round(p.duration)]);
    done++;
    console.log(`${done}/${items.length} ${m.title}`);
  } catch (e) { failed++; console.error(`Échec : ${m.title} (${(e as Error).message})`); } finally { await rm(raw, { force: true }); await rm(out, { force: true }); }
}
let i = 0;
// Une seule tâche à la fois par défaut, en priorité basse : l'ordinateur reste utilisable.
os.setPriority(os.constants.priority.PRIORITY_LOW);
await Promise.all(Array.from({ length: Number(arg("--jobs") ?? 1) }).map(async () => { while (i < items.length) await one(items[i++]); }));
await rm(dir, { recursive: true, force: true });
await close();
console.log(`${done} copiés, ${failed} échecs.`);
process.exitCode = failed ? 1 : 0;
