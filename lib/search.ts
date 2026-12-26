import { norm } from "./titles.ts";

/** Rapproche les orthographes courantes : Khoutba/Xutba, Thiès/Ties, Guéoul/Gueul, Sourate/Surat… */
const sound = (s: string) =>
  norm(s).replace(/kh|x/g, "h").replace(/dj/g, "j").replace(/th/g, "t").replace(/ou|w/g, "u").replace(/q|c(?!h)/g, "k").replace(/ph/g, "f").replace(/ch/g, "s").replace(/gu(?=[ei])/g, "g").replace(/z/g, "s").replace(/(.)\1+/g, "$1").replace(/e\b/g, "");

function near(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(row[j] + 1, cur[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > max) return false;
    row = cur;
  }
  return row[b.length] <= max;
}

export type Indexed<T> = { item: T; words: string[]; plain: string };
export const buildIndex = <T,>(items: T[], text: (t: T) => string): Indexed<T>[] =>
  items.map((item) => { const s = text(item); return { item, words: sound(s).split(" "), plain: norm(s) }; });

export function searchIndex<T>(index: Indexed<T>[], q: string): T[] {
  const plain = norm(q);
  const terms = sound(q).split(" ").filter(Boolean);
  if (!terms.length) return [];
  const out: { item: T; score: number; i: number }[] = [];
  index.forEach((e, i) => {
    let score = e.plain.startsWith(plain) ? 6 : e.plain.includes(plain) ? 4 : 0;
    for (const t of terms) {
      const digit = /^\d+$/.test(t);
      const s = e.words.includes(t) ? 3 : digit ? 0 : e.words.some((w) => w.startsWith(t)) ? 2 : t.length > 3 && e.words.some((w) => near(t, w, t.length > 6 ? 2 : 1)) ? 1 : 0;
      if (!s) return;
      score += s;
    }
    out.push({ item: e.item, score, i });
  });
  // Les rapprochements approximatifs ne servent que si rien ne correspond vraiment.
  const sure = out.filter((o) => o.score >= 2 * terms.length);
  return (sure.length ? sure : out).sort((a, b) => b.score - a.score || a.i - b.i).map((o) => o.item);
}
