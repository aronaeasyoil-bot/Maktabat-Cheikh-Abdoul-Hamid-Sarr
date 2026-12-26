/**
 * Reconstruit server/catalog.json (catalogue initial du site) depuis Google Drive.
 * Usage : node --env-file=.env.local scripts/build-catalog.ts [arbre.json durées.json]
 * Les deux fichiers facultatifs évitent de relire Drive.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { open, stat } from "node:fs/promises";
import { buildCatalog, isMedia, extOf, mediaId, PHOTOS, type Probed } from "../lib/catalog-build.ts";
import { crawl, driveSize, pool, probeDrive, type DriveEntry } from "../lib/drive.ts";
import { probe } from "../lib/probe.ts";
import { seal } from "../lib/server/seal.ts";

const [treeFile, probeFile] = process.argv.slice(2);
const entries: DriveEntry[] = treeFile ? JSON.parse(readFileSync(treeFile, "utf8")) : await crawl();
const probes: Record<string, Probed> = probeFile ? JSON.parse(readFileSync(probeFile, "utf8")) : {};
if (!probeFile) {
  await pool(entries.filter((e) => !e.folder && isMedia(e.name)), 12, async (f) => {
    const ext = extOf(f.name);
    try {
      probes[f.id] = ["mp3", "wav", "m4a", "mp4", "3gp", "3gpp"].includes(ext) ? await probeDrive(f.id, ext) : { bytes: await driveSize(f.id) };
    } catch (e) { probes[f.id] = { error: String(e) }; }
  });
}
const OUT = "server/catalog.json";
const before: Record<string, string> = {};
if (existsSync(OUT)) for (const m of JSON.parse(readFileSync(OUT, "utf8")).media) before[m.id] = m.addedAt;
const legacy = new Set<string>(process.env.LEGACY_IDS_FILE ? JSON.parse(readFileSync(process.env.LEGACY_IDS_FILE, "utf8")) : []);
const today = new Date().toISOString().slice(0, 10);
const cat = buildCatalog(entries, probes, (id) => (legacy.has(id) ? "2026-07-01" : before[mediaId(id)] ?? today));

// Vidéos déjà présentes dans le projet (assets/videos), jamais publiées sur l'ancien site.
const locals = ["enseignement-01", "conference-01", "sermon-01", "archive-01"];
for (const [i, name] of locals.entries()) {
  const path = `assets/videos/${name}.mp4`;
  const fh = await open(path);
  const bytes = (await stat(path)).size;
  const p = await probe("mp4", async (s, e) => {
    const b = new Uint8Array(e - s + 1);
    await fh.read(b, 0, b.length, s);
    return b;
  }, bytes);
  await fh.close();
  const id = mediaId(`local:${name}`);
  cat.media.push({
    id, kind: "video", title: `Le Cheikh en vidéo ${i + 1}`, collection: "videos", category: "videos", order: 10 + i, duration: Math.round(p.duration),
    bytes, mime: "video/mp4", ext: "mp4", cover: PHOTOS[[2, 0, 0, 0][i] ?? 0], status: "ready", addedAt: before[id] ?? today,
  });
  cat.sources[id] = { ref: `local:${name}`, preview: p.preview, previewMode: p.previewMode };
}
writeFileSync(OUT, JSON.stringify({ collections: cat.collections, media: cat.media, sources: seal(JSON.stringify(cat.sources)), skipped: seal(JSON.stringify(cat.skipped)) }));
console.log(`${cat.collections.length} collections, ${cat.media.length} médias, ${cat.media.filter((m) => m.status === "ready").length} lisibles`);
