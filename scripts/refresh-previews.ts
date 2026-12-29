/**
 * Recalcule l'extrait offert (lib/preview.ts) de chaque média du stockage privé, en lisant seulement les en-têtes.
 * Usage : node --env-file=.env.local scripts/refresh-previews.ts [--write] [--out fichier.json]
 */
import { writeFileSync } from "node:fs";
import pg from "pg";
import { pool } from "../lib/drive.ts";
import { probe } from "../lib/probe.ts";
import { presign } from "../lib/server/r2.ts";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 }), write = process.argv.includes("--write"), out = process.argv.indexOf("--out");
const { rows } = await db.query("select id,title,ext,bytes::float8 as bytes,duration,source->>'ref' as ref from media where source->>'ref' like 'r2:%' order by id");
const done: Record<string, { bytes: number; preview: [number, number][]; previewMode: string }> = {}, bad: string[] = [];
await pool(rows, 12, async (m: any) => {
  try {
    const url = presign("GET", m.ref.slice(3), 900);
    const p = await probe(m.ext, async (s, e) => {
      for (let n = 0; ; n++) try {
        const r = await fetch(url, { headers: { range: `bytes=${s}-${e}` }, signal: AbortSignal.timeout(20000) });
        if (r.status !== 206) { await r.body?.cancel(); throw new Error(`lecture ${r.status}`); }
        return new Uint8Array(await r.arrayBuffer());
      } catch (x) { if (n > 2) throw x; }
    }, m.bytes);
    if (!p.preview.length || Math.abs(p.duration - m.duration) > 2) throw new Error(`durée ${p.duration} au lieu de ${m.duration}`);
    done[m.id] = { bytes: m.bytes, preview: p.preview, previewMode: p.previewMode };
  } catch (e) { bad.push(`${m.id} ${m.title} : ${(e as Error).message}`); }
});
if (write) await db.query(`update media m set source=m.source || jsonb_build_object('preview',x.preview,'previewMode',x."previewMode")
  from jsonb_to_recordset($1::jsonb) as x(id text,preview jsonb,"previewMode" text) where m.id=x.id`, [JSON.stringify(Object.entries(done).map(([id, v]) => ({ id, ...v })))]);
if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify(done));
console.log(`${Object.keys(done).length} extraits ${write ? "enregistrés" : "calculés"} sur ${rows.length}, ${bad.length} échecs`);
bad.forEach((b) => console.log(b));
await db.end();
