/**
 * Lecture des vraies durées et calcul de la fenêtre gratuite de 60 secondes,
 * à partir de quelques octets du fichier (aucun téléchargement complet).
 */
export type ReadRange = (start: number, end: number) => Promise<Uint8Array>;
export type Probe = {
  duration: number;
  /** Intervalles d'octets [début, fin] lisibles sans abonnement. */
  preview: [number, number][];
  /** "cut" : le fichier est présenté comme plus court ; "window" : taille réelle conservée (MP4). */
  previewMode: "cut" | "window";
  hasVideo: boolean;
  codecOk: boolean;
};

export const PREVIEW_SECONDS = 60;
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const le32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const tag = (b: Uint8Array, o: number, n = 4) => String.fromCharCode(...b.subarray(o, o + n));

const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

type Frame = { bitrate: number; rate: number; samples: number; size: number; v1: boolean; mono: boolean };
function frameAt(b: Uint8Array, o: number): Frame | null {
  if (o + 4 > b.length || b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) return null;
  const ver = (b[o + 1] >> 3) & 3;
  const layer = (b[o + 1] >> 1) & 3;
  if (ver === 1 || layer !== 1) return null;
  const bi = b[o + 2] >> 4;
  const si = (b[o + 2] >> 2) & 3;
  if (bi === 0 || bi === 15 || si === 3) return null;
  const v1 = ver === 3;
  const bitrate = (v1 ? BR1 : BR2)[bi] * 1000;
  const rate = [44100, 48000, 32000][si] / (v1 ? 1 : ver === 2 ? 2 : 4);
  const samples = v1 ? 1152 : 576;
  const size = Math.floor((samples / 8) * bitrate / rate) + ((b[o + 2] >> 1) & 1);
  return { bitrate, rate, samples, size, v1, mono: b[o + 3] >> 6 === 3 };
}

/** Débit moyen de trames consécutives ; null si la synchronisation est perdue. */
function averageBitrate(b: Uint8Array): { avg: number; constant: boolean } | null {
  for (let s = 0; s < b.length - 4; s++) {
    let o = s, n = 0, sum = 0, first = 0, constant = true;
    for (let f = frameAt(b, o); f; f = frameAt(b, o)) {
      if (!n) first = f.bitrate;
      else if (f.bitrate !== first) constant = false;
      sum += f.bitrate;
      n++;
      o += f.size;
    }
    if (n >= 4) return { avg: sum / n, constant };
  }
  return null;
}

async function probeMp3(read: ReadRange, size: number): Promise<Probe> {
  let start = 0;
  let head = await read(0, Math.min(size, 16384) - 1);
  if (tag(head, 0, 3) === "ID3") {
    start = 10 + ((head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9]);
    if (start + 8192 > head.length) head = await read(start, Math.min(size, start + 16384) - 1);
    else head = head.subarray(start);
  }
  let o = 0;
  let f: Frame | null = null;
  for (; o < head.length - 4; o++) {
    f = frameAt(head, o);
    if (f && frameAt(head, o + f.size)) break;
    f = null;
  }
  if (!f) throw new Error("mp3_sync");
  const audioStart = start + o;
  const audioBytes = size - audioStart;
  let duration = 0;
  const x = o + 4 + (f.v1 ? (f.mono ? 17 : 32) : f.mono ? 9 : 17);
  const t = tag(head, x);
  if ((t === "Xing" || t === "Info") && head[x + 7] & 1) duration = (u32(head, x + 8) * f.samples) / f.rate;
  else if (tag(head, o + 36) === "VBRI") duration = (u32(head, o + 50) * f.samples) / f.rate;
  if (!duration) {
    // Pas d'en-tête : on vérifie le débit au début, au milieu et vers la fin.
    const spots = [0.3, 0.6, 0.9].map((p) => audioStart + Math.floor(audioBytes * p));
    const parts = await Promise.all(spots.map((s) => read(s, Math.min(size, s + 12288) - 1)));
    const rates = [averageBitrate(head), ...parts.map(averageBitrate)].filter((r) => r !== null);
    if (!rates.length) throw new Error("mp3_bitrate");
    duration = (audioBytes * 8) / (rates.reduce((a, r) => a + r.avg, 0) / rates.length);
  }
  const limit = audioStart + Math.floor((audioBytes / duration) * PREVIEW_SECONDS);
  return { duration, preview: [[0, Math.min(size, limit) - 1]], previewMode: "cut", hasVideo: false, codecOk: true };
}

async function probeWav(read: ReadRange, size: number): Promise<Probe> {
  const b = await read(0, Math.min(size, 8192) - 1);
  if (tag(b, 0) !== "RIFF") throw new Error("wav_header");
  let o = 12, byteRate = 0, fmt = 0;
  while (o + 8 < b.length) {
    const id = tag(b, o), len = le32(b, o + 4);
    if (id === "fmt ") { fmt = b[o + 8] | (b[o + 9] << 8); byteRate = le32(b, o + 16); }
    if (id === "data") {
      const bytes = Math.min(len || size, size - o - 8);
      return {
        duration: bytes / byteRate,
        preview: [[0, Math.min(size, o + 8 + byteRate * PREVIEW_SECONDS) - 1]],
        previewMode: "cut", hasVideo: false, codecOk: fmt === 1 || fmt === 3 || fmt === 0xfffe,
      };
    }
    o += 8 + len + (len & 1);
  }
  throw new Error("wav_data");
}

type Box = { type: string; start: number; body: number; end: number };
function boxes(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  for (let o = from; o + 8 <= to; ) {
    let len = u32(b, o), h = 8;
    if (len === 1) { len = u32(b, o + 8) * 2 ** 32 + u32(b, o + 12); h = 16; }
    if (len === 0) len = to - o;
    if (len < 8) break;
    out.push({ type: tag(b, o + 4), start: o, body: o + h, end: Math.min(to, o + len) });
    o += len;
  }
  return out;
}

async function probeMp4(read: ReadRange, size: number): Promise<Probe> {
  let pos = 0, moovStart = -1, moovEnd = -1;
  for (let i = 0; i < 40 && pos + 8 <= size; i++) {
    const h = await read(pos, Math.min(size, pos + 16) - 1);
    let len = u32(h, 0);
    if (len === 1) len = u32(h, 8) * 2 ** 32 + u32(h, 12);
    if (len === 0) len = size - pos;
    if (len < 8) break;
    if (tag(h, 4) === "moov") { moovStart = pos; moovEnd = pos + len; break; }
    pos += len;
  }
  if (moovStart < 0) throw new Error("mp4_moov");
  const b = await read(moovStart, moovEnd - 1);
  const top = boxes(b, 8, b.length);
  const find = (list: Box[], t: string) => list.find((x) => x.type === t);
  const spans: [number, number][] = [[0, Math.min(size, 65536) - 1], [moovStart, moovEnd - 1]];
  let duration = 0, hasVideo = false, codecOk = true;
  for (const trak of top.filter((x) => x.type === "trak")) {
    const mdia = find(boxes(b, trak.body, trak.end), "mdia");
    if (!mdia) continue;
    const m = boxes(b, mdia.body, mdia.end);
    const hdlr = find(m, "hdlr"), mdhd = find(m, "mdhd"), minf = find(m, "minf");
    if (!hdlr || !mdhd || !minf) continue;
    const kind = tag(b, hdlr.body + 8);
    if (kind !== "soun" && kind !== "vide") continue;
    const v1 = b[mdhd.body] === 1;
    const scale = u32(b, mdhd.body + (v1 ? 20 : 12));
    const dur = v1 ? u32(b, mdhd.body + 24) * 2 ** 32 + u32(b, mdhd.body + 28) : u32(b, mdhd.body + 16);
    duration = Math.max(duration, dur / scale);
    const stbl = find(boxes(b, minf.body, minf.end), "stbl");
    if (!stbl) continue;
    const s = boxes(b, stbl.body, stbl.end);
    const stsd = find(s, "stsd"), stts = find(s, "stts"), stsc = find(s, "stsc"), co = find(s, "stco") ?? find(s, "co64");
    if (stsd) {
      const codec = tag(b, stsd.body + 12);
      if (kind === "vide") hasVideo = true;
      if (!["avc1", "avc3", "hvc1", "mp4a", ".mp3"].includes(codec)) codecOk = false;
    }
    if (!stts || !stsc || !co) continue;
    // Nombre d'échantillons contenus dans les 60 premières secondes.
    let time = 0, samples = 0;
    for (let i = 0, n = u32(b, stts.body + 4); i < n && time < PREVIEW_SECONDS * scale; i++) {
      const c = u32(b, stts.body + 8 + i * 8), d = u32(b, stts.body + 12 + i * 8);
      const take = d ? Math.min(c, Math.ceil((PREVIEW_SECONDS * scale - time) / d)) : c;
      samples += take;
      time += take * d;
    }
    // Fin exacte du dernier de ces échantillons : morceau (chunk) puis tailles individuelles.
    const stsz = find(s, "stsz");
    const runs = u32(b, stsc.body + 4), chunks = u32(b, co.body + 4), wide = co.type === "co64";
    if (!stsz || !chunks || !samples) continue;
    const at = (i: number) => (wide ? u32(b, co.body + 8 + i * 8) * 2 ** 32 + u32(b, co.body + 12 + i * 8) : u32(b, co.body + 8 + i * 4));
    const fixed = u32(b, stsz.body + 4);
    const sizeOf = (i: number) => fixed || u32(b, stsz.body + 12 + i * 4);
    let done = 0, chunk = 0, lo = Infinity, hi = 0;
    for (let i = 0; i < runs && done < samples; i++) {
      const first = u32(b, stsc.body + 8 + i * 12), per = u32(b, stsc.body + 12 + i * 12);
      const next = i + 1 < runs ? u32(b, stsc.body + 20 + i * 12) : chunks + 1;
      for (chunk = first - 1; chunk < next - 1 && done < samples; chunk++) {
        let end = at(chunk);
        lo = Math.min(lo, end);
        for (let k = 0; k < per && done < samples; k++) end += sizeOf(done++);
        hi = Math.max(hi, end);
      }
    }
    if (hi) spans.push([lo, Math.min(hi, size) - 1]);
  }
  if (!duration) throw new Error("mp4_duration");
  // Fusion des intervalles proches pour éviter les micro-trous entre pistes.
  const preview: [number, number][] = [];
  for (const [s, e] of spans.sort((a, c) => a[0] - c[0])) {
    const last = preview.at(-1);
    if (last && s <= last[1] + 65536) last[1] = Math.max(last[1], e);
    else preview.push([s, e]);
  }
  return { duration, preview, previewMode: "window", hasVideo, codecOk };
}

export async function probe(ext: string, read: ReadRange, size: number): Promise<Probe> {
  if (ext === "mp3") return probeMp3(read, size);
  if (ext === "wav") return probeWav(read, size);
  return probeMp4(read, size);
}
