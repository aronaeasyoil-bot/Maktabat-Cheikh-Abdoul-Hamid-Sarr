/** Pochettes : 11 photos du Cheikh, 3 cadrages chacune (entier, portrait, décalé), réparties pour que deux voisines ne se ressemblent pas. */
const COUNT = 11, FRAMES = ["", "-b", "-c"], REACH = 6;
/** Tenues proches : à ne pas placer côte à côte non plus. */
const LOOK = [0, 1, 2, 2, 3, 4, 5, 4, 3, 4, 3, 1];
export const PHOTO_IDS = Array.from({ length: COUNT }, (_, i) => i + 1);
export const photo = (n: number, frame = 0) => `/assets/images/photo-${n}${FRAMES[frame]}.jpg`;
export const photoOf = (cover: string) => Number(cover.match(/\/assets\/images\/photo-(\d+)(?:-[bc])?\.jpg$/)?.[1] ?? 0);
export const HERO_PHOTOS: Record<string, number> = { fakiha: 1, "al-fatiha": 7, "ibn-hanchir": 6, sourates: 8, gaya: 2, khoutba: 9, ramadan: 10 };

type Item = { id: string; cover: string };
/** Donne à chaque élément la photo la moins vue parmi ses voisins, dans chacune des listes où il s'affiche. */
export function spreadCovers(lists: Item[][], fixed = new Map<string, number>()): Map<string, string> {
  const near = new Map<string, Map<string, number>>(), items = new Map<string, Item>(), chosen = new Map<string, number>(), used = new Array(COUNT + 1).fill(0);
  for (const l of lists) l.forEach((a, i) => {
    items.set(a.id, a);
    const n = near.get(a.id) ?? near.set(a.id, new Map()).get(a.id)!;
    for (let d = -REACH; d <= REACH; d++) { const b = l[i + d]; if (d && b) n.set(b.id, (n.get(b.id) ?? 0) + 1 / Math.abs(d)); }
  });
  for (const [id, n] of fixed) if (items.has(id)) { chosen.set(id, n); used[n]++; }
  // Une image choisie à la main dans l'administration reste en place.
  for (const [id, it] of items) if (!photoOf(it.cover)) chosen.set(id, 0);
  const cost = (id: string, n: number) => { let c = used[n] * 0.02; for (const [o, w] of near.get(id)!) { const m = chosen.get(o); if (m) c += m === n ? 4 * w : LOOK[m] === LOOK[n] ? w : 0; } return c; };
  const pick = (id: string) => PHOTO_IDS.reduce((a, n) => (cost(id, n) < cost(id, a) ? n : a), 1);
  for (const id of items.keys()) if (!chosen.has(id)) { const n = pick(id); chosen.set(id, n); used[n]++; }
  // Seconde passe : les premiers choisis ne connaissaient pas encore leurs voisins.
  for (let r = 0; r < 3; r++) for (const id of items.keys()) { const old = chosen.get(id)!; if (!old || fixed.has(id)) continue; used[old]--; const n = pick(id); chosen.set(id, n); used[n]++; }
  const seen = new Array(COUNT + 1).fill(0), out = new Map<string, string>();
  for (const id of items.keys()) { const n = chosen.get(id)!; if (n) out.set(id, photo(n, seen[n]++ % FRAMES.length)); }
  return out;
}

/** Dans une rangée de l'accueil : même contenu, ordre légèrement ajusté pour alterner les photos. */
export function alternate<T extends { cover: string }>(list: T[], gap = 5): T[] {
  const rest = [...list], out: T[] = [];
  while (rest.length) {
    const last = out.slice(-gap).map((m) => photoOf(m.cover));
    let best = 0, score = Infinity;
    for (let i = 0; i < Math.min(rest.length, 14) && score; i++) {
      const p = photoOf(rest[i].cover), at = last.lastIndexOf(p), s = (p && at >= 0 ? 10 + at : 0) + (LOOK[p] && LOOK[p] === LOOK[last.at(-1) ?? 0] ? 3 : 0);
      if (s < score) { score = s; best = i; }
    }
    out.push(...rest.splice(best, 1));
  }
  return out;
}

type C = Item & { title: string; category: string };
type M = Item & { collection: string; kind: string; category: string; addedAt?: string };
/** Tout le catalogue, `media` étant déjà dans l'ordre d'affichage. */
export function dress(collections: C[], media: M[]) {
  const byName = [...collections].sort((a, b) => a.title.localeCompare(b.title, "fr")), size = new Map<string, number>();
  for (const m of media) size.set(m.collection, (size.get(m.collection) ?? 0) + 1);
  const groups = [...new Set(collections.map((c) => c.category))].map((k) => byName.filter((c) => c.category === k));
  const bySize = [...collections].sort((a, b) => (size.get(b.id) ?? 0) - (size.get(a.id) ?? 0)).slice(0, 14);
  const cs = spreadCovers([bySize, ...groups, byName], new Map(Object.entries(HERO_PHOTOS)));
  // Le premier contenu d'un dossier porte la photo du dossier.
  const first = new Map<string, number>(), seen = new Set<string>();
  for (const m of media) if (!seen.has(m.collection)) { seen.add(m.collection); const n = photoOf(cs.get(m.collection) ?? ""); if (n) first.set(m.id, n); }
  return { collections: cs, media: spreadCovers([media, media.filter((m) => m.category === "videos"), media.filter((m) => m.kind === "video")], first) };
}
