/** Transforme les noms techniques des fichiers et dossiers Drive en titres lisibles, sans rien inventer. */
export type Category = "enseignements" | "conferences" | "gamou" | "ziar" | "khoutba" | "archives" | "videos";
export const CATEGORIES: Category[] = ["enseignements", "conferences", "gamou", "ziar", "khoutba", "archives", "videos"];

export const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const slug = (s: string) => norm(s).replace(/ /g, "-") || "collection";

const F: Record<string, [string, Category]> = {
  "al waliou mourchidanne": ["Al Waliou Mourchidanne", "enseignements"],
  "abada bouruq": ["Abadâ Bourûq", "enseignements"],
  "al haqiqatoul mouhammadiyya": ["Al Haqîqatoul Mouhammadiyya", "enseignements"],
  alfatiha: ["Al Fâtiha", "enseignements"],
  "tivaouane 31 12 08": ["Tivaouane, 31 décembre 2008", "gamou"],
  badar: ["Badar 1997", "archives"],
  "chez muqadam": ["Chez Mouqadam", "conferences"],
  "chiekh m hamid": ["Cheikh M. Hamid", "archives"],
  "gam dudu ba": ["Gamou Dudu Ba", "gamou"],
  "gamou lib 4": ["Gamou Liberté 4", "gamou"],
  gaya: ["Gaya", "conferences"],
  "defendre les saints": ["Obligation de défendre les Saints", "enseignements"],
  "devoirs conjoints s maodo": ["Devoirs des conjoints", "enseignements"],
  divers: ["Divers", "archives"],
  "fakiha mp3": ["Fakiha", "enseignements"],
  "gaya 2005": ["Gaya 2005", "conferences"],
  "gaya 2008": ["Gaya 2008", "conferences"],
  "gaya 2009": ["Gaya 2009", "conferences"],
  "gaya tarbiyya": ["Gaya Tarbiyya", "enseignements"],
  "gamou 2013": ["Gamou 2013", "gamou"],
  "hadji omar": ["El Hadji Omar 2005", "conferences"],
  "hikam nafs": ["Hikam Nafs", "enseignements"],
  "jawharatoulkamal salatoul fatiha": ["Jawharatoul Kamal et Salatoul Fatiha", "enseignements"],
  "ibn hanchir abdoul hamid": ["Ibn Hanchir", "enseignements"],
  gueoul2012: ["Guéoul 2012", "conferences"],
  kaolack: ["Kaolack 2009", "conferences"],
  goree: ["Gorée", "conferences"],
  khoutba: ["Khoutba", "khoutba"],
  mbour: ["Mbour 2012", "conferences"],
  "kifaya mp3": ["Kifaya", "enseignements"],
  "katmiya 2013 audio": ["Katmiya 2013", "enseignements"],
  "katmiyya 2012": ["Katmiyya 2012", "enseignements"],
  "ndar 2008": ["Ndar 2008", "conferences"],
  pa: ["Conférence PA", "conferences"],
  "pa 2012 cerno": ["PA 2012 (Cerno)", "conferences"],
  "les z": ["Les Z", "archives"],
  qrconver: ["QR", "archives"],
  maouloud: ["Maouloud 2008", "gamou"],
  "ramadan 2003": ["Ramadan 2003", "enseignements"],
  "ramadan 2010": ["Ramadan 2010", "enseignements"],
  "risalatu latifa 31 12 02": ["Risâlatou Latîfa, 31 décembre 2002", "enseignements"],
  salat: ["Salât", "enseignements"],
  "serigne amadou cisse xutba korite": ["Serigne Amadou Cissé, khoutba de la Korité", "khoutba"],
  "serigne habib sy": ["Serigne Habib Sy", "archives"],
  souratanissa: ["Sourate An-Nissâ", "enseignements"],
  sarr: ["Enregistrements 2014 et 2015", "conferences"],
  "seydou welle": ["Seydou Wellé", "archives"],
  thies: ["Thiès", "conferences"],
  "sourate youssouf": ["Sourate Youssouf", "enseignements"],
  "siradjou salik": ["Sirâdjou Sâlik", "enseignements"],
  "souratoun nour": ["Sourate An-Nour", "enseignements"],
  tawhid: ["Tawhid", "enseignements"],
  "tivaoune 2012": ["Tivaouane 2012", "gamou"],
  waxtaan: ["Waxtaan", "conferences"],
  "wer wi": ["Wêr wi, Hilalou Ramadan", "enseignements"],
  tiv2010: ["Tivaouane, 31 décembre 2010", "gamou"],
  "video phone": ["Vidéos", "videos"],
  ziarr: ["Ziar Tamkharit", "ziar"],
  "ziar cheix mawloud": ["Ziar Cheikh Mawloud", "ziar"],
  "wa mpal": ["Wa Mpal", "archives"],
  "ziar aout 11": ["Ziar, août 2011", "ziar"],
  "ziar dara j koor": ["Ziar Dara J koor", "ziar"],
  "hizbou assayfiyyou": ["Hizbou Assayfiyyou", "enseignements"],
  "ziar liberte 5 2012": ["Ziar Liberté 5, 2012", "ziar"],
};

export function folderInfo(name: string): { title: string; category: Category } {
  const n = norm(name);
  if (F[n]) return { title: F[n][0], category: F[n][1] };
  const title = clean(name);
  const category: Category = /gamou|mawl|maoul/.test(n) ? "gamou" : /ziar/.test(n) ? "ziar" : /khoutba|xutba/.test(n) ? "khoutba"
    : /video/.test(n) ? "videos" : /conf|waxtaan/.test(n) ? "conferences" : "archives";
  return { title, category };
}

/** Titres d'exception, indexés par nom de fichier normalisé (sans extension). */
const X: Record<string, string> = {
  "853538 10151431015639599 1025884346 n": "Vidéo d'archive",
  marabout: "Marabout",
  "gaya 2011": "Gaya 2011",
  "nguente muqadam": "Nguenté Mouqadam",
  "theis 2o13 1": "Thiès 2013, partie 1",
  "theis 2013 2": "Thiès 2013, partie 2",
  "ziarra tamkharit 2013": "Ziarra Tamkharit 2013",
  "3 c a h s gueoul 14 06 09": "Guéoul, 14 juin 2009",
  "dabakh contre les franc macons youtube": "Dabakh contre les francs-maçons",
  "douah wazifa m ndiay": "Douah Wazifa, M. Ndiaye",
  katmiya14: "Katmiya 2014",
  "recitation de daaka ahmed tidjanie sow youtube": "Récitation de Daaka, Ahmed Tidjanie Sow",
  "025 abdou hamid sarr al waliou mourchidanne vol1": "Al Waliou Mourchidanne, volume 1",
  "026 abdou hamid sarr al waliou mourchidanne vol1suite": "Al Waliou Mourchidanne, volume 1 (suite)",
  "027 abdou hamid sarr al waliou mourchidanne vol2": "Al Waliou Mourchidanne, volume 2",
  "028 abdou hamid sarr al waliou mourchidanne vol2 suite": "Al Waliou Mourchidanne, volume 2 (suite)",
  "31 decembre 2005": "31 décembre 2005",
  "31decembre": "31 décembre",
  "p a 2007 2": "PA 2007, partie 2",
  "ziar kor 2006": "Ziâr kôr 2006",
  "al mazahiboul arba a": "Al Mazâhiboul Arba'a",
  "chartes tariqa tidjane": "Chartes de la Tarîqa Tidjâne",
  "babacar kasse": "Babacar Kassé",
  "cheikh hamid": "Cheikh Hamid",
  hamid: "Hamid",
  "s abdoulaye mbaye": "S. Abdoulaye Mbaye",
  "affe djolof 2014": "Affé Djolof 2014",
  "afe 2015": "Affé 2015",
  "gamou pikine 2015": "Gamou Pikine 2015",
  "gueoul 2015": "Guéoul 2015",
  "guediawaye1": "Guédiawaye, partie 1",
  "guediawaye2": "Guédiawaye, partie 2",
  "vocal 040": "Enregistrement vocal 40",
  "katmiya 2013 wazifa": "Katmiya 2013, Wazifa",
  "katmiyya chez mouqadam": "Katmiyya 2012, chez Mouqadam",
  "cherif ibrahima aidara": "Chérif Ibrahima Aïdara",
  cheikhou: "Cheikhou",
  mounyah: "Mounyah",
  "thierno boyinadji": "Thierno Boyinadji",
  "ziara aout 11": "Ziar, août 2011, partie 1",
  "ziara aout 2011": "Ziar, août 2011, partie 2",
  "abdou hamid sarr thies 2010 1": "Thiès 2010, partie 1",
  "abdou hamid sarr thies 2010 2": "Thiès 2010, partie 2",
  "a12 05 12 16 19": "Mbour 2012, partie 1",
  "a12 05 12 17 47": "Mbour 2012, partie 2",
  "salatufatihi1": "Salatoul Fatiha, partie 1",
  "salatulfatihi2": "Salatoul Fatiha, partie 2",
  "jawratulkamal1": "Jawharatoul Kamal, partie 1",
  "jawratulkamal2": "Jawharatoul Kamal, partie 2",
  "as salatou wa tahara1": "As-Salâtou wa Tahâra, partie 1",
  "as salatoul wa tahara2": "As-Salâtou wa Tahâra, partie 2",
  "la priere dans khalil1": "La prière dans Khalîl, partie 1",
  "la priere dans khalil2": "La prière dans Khalîl, partie 2",
  "gaya 2009 2 1": "Gaya 2009, partie 2 (1)",
  "gaya 2009 2 2": "Gaya 2009, partie 2 (2)",
  "gaya 2009 2 3": "Gaya 2009, partie 2 (3)",
  "tivaouane 2015": "Tivaouane 2015",
  "gamou 2": "@Gamou, partie 2",
  "gamou 3": "@Gamou, partie 3",
  "gamou 4": "@Gamou, partie 4",
  gamou: "@Gamou, partie 1",
  "ziar tamxarit1 2012": "Ziar Tamkharit 2012",
  "fakiha 01": "Fakiha, introduction",
};
/** Noms sans signification propre : le titre vient alors de la collection. */
const GENERIC = /^(a?track|s|z|qr|vocal|recording|clip audio|mediatech|nissa|youssouf|journee+|gamou|gaya|gueoul|khoutba|kifaya|fakiha|fatiha|tawhid|sayfiyyou vol|siraaju saalik|serigne habib|chez muqadam|ibn hanchir|badar u 19 1997|elhadji omar.*|gorre|ziar daraji|lt4|tiv.*|serigne amadou cisse|haqiqatoul mouhammadiyya|risalato?u latifa|gamou hamid sarr|capture.*|20120922|kaolack.*|conference abdoul hamid sarr|katmiya 2013 audio|ndar 2008|ramadan 2003|gaya 2008|gaya 2005|hilalou ramadan|abada bouruq|obligation de defendre les saints|devoir de conjoints.*)?$/;

const strip = (f: string) => f.replace(/(\.(mp3|m4a|wav|wma|wmv|amr|mp4|3gpp?|avi|flv|partial))+$/i, "");
export function clean(name: string): string {
  const t = strip(name).replace(/[_]+/g, " ").replace(/\s*-\s*YouTube$/i, "").replace(/\s+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const MONTHS: Record<string, string> = { avr: "avril" };

export function fileInfo(file: string, collection: string | null, folderSize = 2): { title: string; order: number } {
  const n = norm(strip(file));
  const direct = X[n];
  const num = Number((n.match(/(\d+)\s*$/) ?? n.match(/^(\d+)\b/) ?? [])[1] ?? 0);
  const rec = strip(file).match(/Recorded Audio (\d{4})-(\w+)\.-(\d+) (\d+)-(\d+)/);
  if (rec) return { title: `Maouloud, ${Number(rec[3])} ${MONTHS[rec[2]] ?? rec[2]} ${rec[1]}, ${rec[4]} h ${rec[5]}`, order: Number(rec[3]) * 10000 + Number(rec[4]) * 100 + Number(rec[5]) };
  if (direct?.startsWith("@")) return collection === "Thiès" ? { title: `Thiès, ${direct.slice(1)}`, order: 10 + num } : { title: `${collection}, partie ${num || 1}`, order: num || 1 };
  if (direct) return { title: direct, order: num };
  let part = 0, base = n;
  const piste = n.match(/^(.*?)\s*\d+ piste (\d+)(?: \d+)?$/);
  const lead = n.match(/^(\d{1,2}) (.+)$/);
  const devoir = n.match(/^devoir (\d) /);
  const thiaroye = n.match(/^katmiyya thiaroye(\d)$/);
  if (thiaroye) return { title: `Katmiyya 2012, Thiaroye, partie ${thiaroye[1]}`, order: Number(thiaroye[1]) };
  if (devoir) { base = "devoir de conjoints"; part = Number(devoir[1]); }
  else if (piste) { base = piste[1].trim(); part = Number(piste[2]); }
  else if (lead && !/\d\s*$/.test(lead[2])) { part = Number(lead[1]); base = lead[2]; }
  else if (/^\d (conference|kaolack)/.test(n)) { part = Number(n[0]); base = n.slice(2); }
  else if (/^capture/.test(n)) { part = 0; }
  else { const m = n.match(/^(.*?)\s*0*(\d+)$/); if (m) { base = m[1].trim(); part = Number(m[2]); } else base = n; }
  if (/^p\d+ \d+$/.test(base)) base = "";
  if (/^fakiha44/.test(n)) { base = "fakiha"; part = 44; }
  if (collection && GENERIC.test(base)) {
    return { title: part || folderSize > 1 ? `${collection}, partie ${part || 1}` : collection, order: part || 1 };
  }
  return { title: clean(file), order: num };
}

/** Clé servant à repérer deux versions du même enregistrement (WAV + MP3, WMV + MP3…). */
export const twinKey = (file: string) => norm(strip(file)).replace(/^gorre/, "goree").replace(/journe+e?/, "journee").replace(/ /g, "");
