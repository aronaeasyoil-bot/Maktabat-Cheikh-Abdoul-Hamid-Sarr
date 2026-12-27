import type { Collection, Media } from "./catalog-build.ts";
import { norm, slug, type Category } from "./titles.ts";

/** Grands dossiers : tout ce qui porte le même nom est réuni, puis rangé par année ou par lieu. */
const FOLDERS: [RegExp, string, Category][] = [
  [/^gaya\b/, "Gaya", "conferences"],
  [/^katmiy+a\b/, "Katmiya", "enseignements"],
  [/^(gamou|maouloud)\b/, "Gamou", "gamou"],
  [/^tivaouane\b/, "Tivaouane", "gamou"],
  [/^ziar+a?\b/, "Ziar", "ziar"],
  [/^gueoul\b/, "Guéoul", "conferences"],
  [/^thies\b/, "Thiès", "conferences"],
  [/^mbour\b/, "Mbour", "conferences"],
  [/^guediawaye\b/, "Guédiawaye", "conferences"],
  [/^affe\b/, "Affé", "conferences"],
  [/^(conference )?pa\b/, "Conférences PA", "conferences"],
  [/\bramadan\b/, "Ramadan", "enseignements"],
  [/^sourate\b/, "Sourates", "enseignements"],
  [/\bkhoutba\b/, "Khoutba", "khoutba"],
];
/** Dossiers fourre-tout : chaque fichier y est rangé d'après son propre titre. */
const MIXED = new Set(["divers", "enregistrements-isoles", "enregistrements-2014-et-2015"]);

const base = (title: string) => title.replace(/ \(\d+\)$/, "").replace(/,? (partie|volume) \d+$/, "").replace(/(\d{4}) \d{1,2}$/, "$1")
  .replace(/^Katmiyya/, "Katmiya").replace(/^(Ziarra|Ziâr)\b/, "Ziar").trim();

export type Place = { id: string; title: string; category: Category; part: string };
export function placeOf(c: { id: string; title: string; category: Category }, title: string): Place {
  const mixed = MIXED.has(c.id), name = mixed ? base(title) : c.title, n = norm(name);
  const f = FOLDERS.find(([re]) => re.test(n));
  if (f) return { id: slug(f[1]), title: f[1], category: f[2], part: base(norm(c.title) === norm(f[1]) || mixed ? title : c.title) };
  if (mixed) return { id: "divers", title: "Divers", category: "archives", part: "" };
  // « Ndar 2008 » ou « Risâlatou Latîfa, 31 décembre 2002 » : l'année devient un sous-dossier.
  const y = c.title.match(/^(.+?),? ((?:\d{1,2} \p{L}+ )?(?:19|20)\d\d)$/u);
  return y ? { id: slug(y[1]), title: y[1], category: c.category, part: c.title } : { id: c.id, title: c.title, category: c.category, part: "" };
}

export function organize<M extends Pick<Media, "title" | "collection" | "category" | "part">>(collections: Collection[], media: M[]) {
  const old = new Map(collections.map((c) => [c.id, c])), out = new Map<string, Collection>();
  for (const m of media) {
    const c = old.get(m.collection);
    if (!c) continue;
    const p = placeOf(c, m.title);
    if (!out.has(p.id)) out.set(p.id, { ...c, id: p.id, title: p.title, category: p.category, order: out.size });
    Object.assign(m, { collection: p.id, category: p.category, part: p.part });
  }
  return { collections: [...out.values()], media };
}

const year = (s: string) => Number(s.match(/(?:19|20)\d\d/)?.[0] ?? 9999);
/** Dans un dossier : par année, puis par nom ; les sons avant les vidéos, dans l'ordre des parties. */
export const inOrder = (a: { part: string; kind: string; order: number; title: string }, b: typeof a) =>
  year(a.part) - year(b.part) || a.part.localeCompare(b.part, "fr", { numeric: true }) || a.kind.localeCompare(b.kind) || a.order - b.order || a.title.localeCompare(b.title, "fr", { numeric: true });
