"use client";
import { PHOTO_IDS } from "@/lib/covers.ts";
import { countryName, flag, showPhone } from "@/lib/countries.ts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DICTS } from "@/lib/i18n.ts";
import { CATEGORIES } from "@/lib/titles.ts";
import { norm } from "@/lib/titles.ts";

type Row = Record<string, any>;
const ERR: Record<string, string> = {
  bad_credentials: "E-mail ou mot de passe incorrect.", too_many_attempts: "Trop d'essais. Patientez 15 minutes.", admin_required: "Votre session a expiré. Rechargez la page.", database_unavailable: "La base de données n'est pas configurée.",
  invalid_url: "Le lien doit commencer par https:// ou /.", document_empty: "Ajoutez un texte ou un fichier PDF.", file_too_large: "Fichier trop lourd : 4 Mo maximum.", unsupported_file: "Formats acceptés : JPG, PNG, WebP et PDF.",
  already_processed: "Ce paiement a déjà été traité.", invalid_email: "Vérifiez l'adresse e-mail.", invalid_number: "Vérifiez le nombre saisi.", weak_password: "Mot de passe trop court ou trop simple.", own_account: "Vous ne pouvez pas désactiver votre propre compte.", sync_running: "Une synchronisation est déjà en cours.",
};
async function api(path: string, data?: Row | FormData) {
  const r = await fetch(`/api/${path}`, data === undefined ? { cache: "no-store" } : data instanceof FormData ? { method: "POST", body: data } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) }).catch(() => null);
  const j = await r?.json().catch(() => ({}));
  if (!r?.ok) throw new Error(ERR[j?.error] ?? "L'opération a échoué. Réessayez.");
  return j;
}
const fields = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Row; };
const date = (d: string, time = false) => new Date(d).toLocaleString("fr-FR", time ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "medium" });
const catName = (k: string) => DICTS.fr[k as "gamou"] ?? k;
const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)} h ` : ""}${Math.floor((s % 3600) / 60)} min`;

function useAct(after?: () => void) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(""); try { await fn(); after?.(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); } };
  return { busy, act, note: error ? <p className="er" role="alert">{error}</p> : null };
}
function useData(path: string) {
  const [data, setData] = useState<Row | null>(null), [error, setError] = useState("");
  const load = useCallback(() => { api(`admin/${path}`).then(setData, (e) => setError(e.message)); }, [path]);
  useEffect(load, [load]);
  return { data, load, wait: error ? <p className="er">{error}</p> : data ? null : <p className="mut">Chargement…</p> };
}
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onClose={onClose} aria-label={title}><div className="fm"><div className="hd"><h2>{title}</h2><button className="bt s" onClick={() => ref.current?.close()}>Fermer</button></div>{children}</div></dialog>;
}
/** Champ image ou PDF : lien, photo existante ou nouveau fichier. */
function FileField({ name, label, value, accept = "image/jpeg,image/png,image/webp" }: { name: string; label: string; value?: string | null; accept?: string }) {
  const [v, setV] = useState(value ?? ""), { busy, act, note } = useAct(), img = !accept.includes("pdf");
  return <div className="fm"><label>{label}<div className="im">{img && v && <img src={v} alt="" />}<input name={name} value={v} onChange={(e) => setV(e.target.value)} placeholder="https://… ou choisir un fichier" /></div></label>
    <label className="mut">{busy ? "Envoi…" : "Choisir un fichier (4 Mo maximum)"}<input type="file" accept={accept} onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const d = new FormData(); d.set("file", f); act(async () => setV((await api("admin/upload", d)).url)); }} /></label>
    {img && <div className="im">{PHOTO_IDS.map((n) => <button type="button" key={n} aria-label={`Photo ${n}`} onClick={() => setV(`/assets/images/photo-${n}.jpg`)} style={{ border: 0, padding: 0, background: "none", cursor: "pointer" }}><img src={`/assets/images/photo-${n}.jpg`} alt="" loading="lazy" /></button>)}</div>}{note}</div>;
}
const CatSelect = ({ value }: { value: string }) => <label>Catégorie<select name="category" defaultValue={value}>{CATEGORIES.map((c) => <option key={c} value={c}>{catName(c)}</option>)}</select></label>;

export function AdminLogin({ ready }: { ready: boolean }) {
  const { busy, act, note } = useAct(), router = useRouter();
  return <main className="lg"><div className="pn"><h1>Administration</h1>{ready ? <form onSubmit={(e) => { const v = fields(e); act(async () => { await api("auth/admin-login", v); router.refresh(); }); }}><label>E-mail<input name="email" type="email" autoComplete="username" required /></label><label>Mot de passe<input name="password" type="password" autoComplete="current-password" required /></label>{note}<button className="bt p" disabled={busy}>Se connecter</button></form> : <p className="inf">La base de données n'est pas encore reliée à cette version du site.</p>}</div></main>;
}

function Overview({ go }: { go: (k: string) => void }) {
  const { data: d, wait } = useData("overview");
  if (!d) return wait;
  const max = Math.max(1, ...d.days.map((x: Row) => x.plays)), svc: [string, boolean, string][] = [["Paiement Wave automatique", d.services.wave, "Clé API et secret du webhook Wave"], ["Envoi d'e-mails", d.services.mail, "Clé Resend et adresse d'envoi"], ["Stockage privé des médias", d.services.storage, "Compte Cloudflare R2"], ["Dossier Google Drive", d.services.drive, "Identifiant du dossier"], ["Synchronisation quotidienne", d.services.cron, "Secret de la tâche planifiée"]];
  return <><h1>Vue d'ensemble</h1>
    {d.pending > 0 && <p className="inf">{d.pending} paiement{d.pending > 1 ? "s" : ""} à vérifier. <button className="bt s" onClick={() => go("payments")}>Vérifier</button></p>}
    <div className="nums">{[["Inscrits", d.members], ["Abonnés actifs", d.subscribers], ["Écoutes, 7 jours", d.week], ["Écoutes au total", d.plays], ["Paiements vérifiés", `${d.revenue.toLocaleString("fr-FR")} F`], ["Contenus en ligne", d.ready], ["À convertir", d.convert], ["Absents du Drive", d.missing]].map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}</div>
    <div className="two"><section className="pn"><h2>Écoutes par jour</h2><div className="chart" role="img" aria-label={d.days.map((x: Row) => `${x.day} : ${x.plays}`).join(", ")}>{d.days.map((x: Row) => <div key={x.day} title={`${x.day} : ${x.plays}`}>{x.plays || ""}<i style={{ height: `${(x.plays / max) * 90}px` }} />{x.day.slice(8)}</div>)}</div></section>
      <section className="pn"><h2>Les plus écoutés</h2>{d.top.length ? <table><tbody>{d.top.map((x: Row, i: number) => <tr key={i}><td>{x.title}</td><td>{x.plays}</td></tr>)}</tbody></table> : <p className="mut">Aucune écoute enregistrée.</p>}</section></div>
    <section className="pn"><h2>Services</h2><table><tbody>{svc.map(([n, on, need]) => <tr key={n}><td>{n}</td><td className="mut">{on ? "" : `Il manque : ${need}`}</td><td><span className={`tg ${on ? "ok" : "wa"}`}>{on ? "Actif" : "À configurer"}</span></td></tr>)}</tbody></table></section></>;
}

function Content() {
  const { data, load, wait } = useData("content"), [tab, setTab] = useState<"media" | "collections">("media"), [q, setQ] = useState(""), [st, setSt] = useState(""), [edit, setEdit] = useState<Row | null>(null), [n, setN] = useState(50);
  const close = () => setEdit(null), { busy, act, note } = useAct(() => { close(); load(); });
  const cols = useMemo(() => new Map<string, Row>((data?.collections ?? []).map((c: Row) => [c.id, c])), [data]);
  if (!data) return wait;
  const k = norm(q), media = (data.media as Row[]).filter((m) => (!st || (st === "missing" ? m.missing : st === "featured" ? m.featured : m.status === st)) && (!k || norm(`${m.title} ${cols.get(m.collection)?.title}`).includes(k)));
  const label: Record<string, [string, string]> = { ready: ["En ligne", "ok"], hidden: ["Masqué", ""], convert: ["À convertir", "wa"] };
  return <><div className="hd"><h1>Contenus</h1><div className="hd"><button className={`bt ${tab === "media" ? "p" : ""}`} onClick={() => setTab("media")}>Audios et vidéos</button><button className={`bt ${tab === "collections" ? "p" : ""}`} onClick={() => setTab("collections")}>Collections</button>{tab === "collections" && <button className="bt" onClick={() => setEdit({ type: "c", category: "enseignements", sort: data.collections.length })}>Ajouter une collection</button>}</div></div>
    {tab === "media" ? <section className="pn"><div className="fl"><input type="search" placeholder="Rechercher" aria-label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} /><select aria-label="État" value={st} onChange={(e) => setSt(e.target.value)}><option value="">Tous les états</option><option value="ready">En ligne</option><option value="hidden">Masqués</option><option value="convert">À convertir</option><option value="missing">Absents du Drive</option><option value="featured">À la une</option></select></div><p className="mut">{media.length} contenus</p>
      <div className="tb"><table><thead><tr><th>Titre</th><th>Collection</th><th>Durée</th><th>État</th><th /></tr></thead><tbody>{media.slice(0, n).map((m) => <tr key={m.id}><td>{m.title} {m.featured && <span className="tg">À la une</span>}</td><td className="mut">{cols.get(m.collection)?.title}</td><td>{m.duration ? clock(m.duration) : m.ext}</td><td><span className={`tg ${m.missing ? "no" : label[m.status][1]}`}>{m.missing ? "Absent du Drive" : label[m.status][0]}</span></td><td><button className="bt s" onClick={() => setEdit({ ...m, type: "m" })}>Modifier</button></td></tr>)}</tbody></table></div>{media.length > n && <button className="bt" onClick={() => setN(n + 100)}>Afficher plus</button>}</section>
      : <section className="pn tb"><table><thead><tr><th /><th>Collection</th><th>Catégorie</th><th>Contenus</th><th /></tr></thead><tbody>{data.collections.map((c: Row) => <tr key={c.id}><td><img src={c.cover} alt="" loading="lazy" /></td><td>{c.title} {c.hidden && <span className="tg">Masquée</span>} {c.premium && <span className="tg ok">Sans extrait</span>}</td><td>{catName(c.category)}</td><td>{data.media.filter((m: Row) => m.collection === c.id).length}</td><td><button className="bt s" onClick={() => setEdit({ ...c, type: "c" })}>Modifier</button></td></tr>)}</tbody></table></section>}
    {edit && <Modal title={edit.id ? "Modifier" : "Nouvelle collection"} onClose={close}><form onSubmit={(e) => { const v = fields(e); act(() => api(edit.type === "m" ? "admin/media-save" : "admin/collection-save", { ...v, id: edit.id })); }}>
      <label>Titre<input name="title" defaultValue={edit.title} required maxLength={160} /></label>
      {edit.type === "m" && <label>Collection<select name="collection" defaultValue={edit.collection}>{data.collections.map((c: Row) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>}
      {edit.type === "m" && <label>Sous-dossier (année ou lieu)<input name="part" defaultValue={edit.part} maxLength={120} list="parts" placeholder="Gaya 2006" /><datalist id="parts">{[...new Set<string>(data.media.filter((m: Row) => m.collection === edit.collection && m.part).map((m: Row) => m.part))].map((x) => <option key={x} value={x} />)}</datalist></label>}
      <div className="fl"><CatSelect value={edit.category} /><label>Ordre<input name="sort" type="number" min={0} defaultValue={edit.sort} required /></label></div>
      <FileField name="cover" label="Pochette" value={edit.cover} /><label>Description<textarea name="description" rows={3} maxLength={2000} defaultValue={edit.description ?? ""} /></label>
      {edit.type === "m" && <label className="ck"><input type="checkbox" name="featured" defaultChecked={edit.featured} />Mettre à la une</label>}{edit.type === "c" && <label className="ck"><input type="checkbox" name="premium" defaultChecked={edit.premium} />Bloquer sans extrait : réservé aux abonnés</label>}{edit.type === "c" && edit.id && <label className="ck"><input type="checkbox" name="applyCategory" />Appliquer la catégorie à tous ses contenus</label>}
      {edit.status === "convert" ? <p className="inf">Ce format ({edit.ext}) doit être converti avant d'être publié.</p> : <label className="ck"><input type="checkbox" name="hidden" defaultChecked={edit.type === "m" ? edit.status === "hidden" : edit.hidden} />Masquer du site</label>}
      {note}<button className="bt p" disabled={busy}>Enregistrer</button></form></Modal>}</>;
}

function Users() {
  const { data, load, wait } = useData("users"), { busy, act, note } = useAct(load), [q, setQ] = useState(""), [cancel, setCancel] = useState<Row | null>(null), [land, setLand] = useState(""), [n, setN] = useState(100);
  const [seen, setSeen] = useState<{ u: Row; plays: Row[] } | null>(null), [link, setLink] = useState<{ u: Row; url: string } | null>(null), [copied, setCopied] = useState(false);
  if (!data) return wait;
  const all = data.users as Row[], members = all.filter((u) => u.role === "member"), week = Date.now() - 7 * 86400_000, digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const lands = Object.entries(members.reduce<Record<string, number>>((a, u) => { if (u.country) a[u.country] = (a[u.country] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);
  const list = all.filter((u) => (!land || u.country === land) && (norm(`${u.name} ${u.email ?? ""}`).includes(norm(q)) || (digits.length > 2 && (u.phone ?? "").includes(digits))));
  const save = () => {
    // Une cellule qui commence par = + - @ serait lue comme une formule par Excel.
    const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
    const rows = [["Prénom", "Nom", "Téléphone", "Pays", "E-mail", "Inscription", "Écoutes", "Dernière écoute"], ...list.map((u) => [u.first_name ?? u.name, u.last_name, u.phone && showPhone(u.phone, u.country), u.country && countryName(u.country, "fr"), u.email, date(u.created_at), u.plays, u.last && date(u.last, true)])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `nafahat-inscrits-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return <><h1>Inscrits et écoutes</h1>{note}
    <div className="nums">{[["Inscrits", members.length], ["Nouveaux, 7 jours", members.filter((u) => +new Date(u.created_at) > week).length], ["Ont écouté, 7 jours", members.filter((u) => u.last && +new Date(u.last) > week).length], ["Écoutes sans compte", data.guests]].map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}</div>
    <section className="pn"><div className="find"><input type="search" placeholder="Nom ou téléphone" aria-label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} /><select aria-label="Pays" value={land} onChange={(e) => setLand(e.target.value)}><option value="">Tous les pays</option>{lands.map(([k, v]) => <option key={k} value={k}>{countryName(k, "fr")} ({v})</option>)}</select><button className="bt" onClick={save} disabled={!list.length}>Télécharger pour Excel</button></div>
    <div className="tb"><table><thead><tr><th>Nom</th><th>Téléphone</th><th>Inscription</th><th>Écoutes</th><th>Abonnement</th><th /></tr></thead><tbody>{list.slice(0, n).map((u) => <tr key={u.id}><td>{u.name} {u.role === "admin" && <span className="tg">Admin</span>}{u.disabled && <span className="tg no">Désactivé</span>}</td><td>{u.phone ? <a href={`tel:${u.phone}`}>{showPhone(u.phone, u.country)}</a> : u.email}<br />{u.country && <span className="mut">{flag(u.country)} {countryName(u.country, "fr")}</span>}</td><td>{date(u.created_at)}</td><td>{u.plays ? <button className="bt s" disabled={busy} onClick={() => act(async () => setSeen({ u, plays: (await api("admin/user-plays", { id: u.id })).plays }))}>{u.plays} écoute{u.plays > 1 ? "s" : ""}</button> : <span className="mut">Aucune</span>}{u.last && <><br /><span className="mut">{date(u.last, true)}</span></>}</td><td>{u.until ? <span className="tg ok">Jusqu'au {date(u.until)}</span> : u.full_access || u.role === "admin" ? <span className="tg ok">Accès offert</span> : <span className="mut">Aucun</span>}</td>
      <td className="acts">{u.until && <button className="bt s" disabled={busy} onClick={() => setCancel(u)}>Arrêter l'abonnement</button>} {u.role !== "admin" && !u.disabled && <button className="bt s" disabled={busy} onClick={() => act(() => api("admin/user-access", { id: u.id, full: !u.full_access }))}>{u.full_access ? "Retirer l'accès offert" : "Offrir l'accès"}</button>} {u.role !== "admin" && <button className="bt s" disabled={busy} onClick={() => act(() => api("admin/user-save", { id: u.id, disabled: !u.disabled }))}>{u.disabled ? "Réactiver" : "Désactiver"}</button>} {u.role !== "admin" && !u.disabled && <button className="bt s" disabled={busy} onClick={() => act(async () => { setCopied(false); setLink({ u, url: (await api("admin/user-reset", { id: u.id })).url }); })}>Mot de passe oublié</button>}</td></tr>)}</tbody></table></div>{!list.length && <p className="mut">Aucun inscrit.</p>}{list.length > n && <button className="bt" onClick={() => setN(n + 200)}>Afficher la suite</button>}</section>
    {seen && <Modal title={`Écoutes de ${seen.u.name}`} onClose={() => setSeen(null)}><table><thead><tr><th>Contenu</th><th>Fois</th><th>Dernière écoute</th></tr></thead><tbody>{seen.plays.map((p, i) => <tr key={i}><td>{p.title}<br /><span className="mut">{p.folder}</span></td><td>{p.n}</td><td>{date(p.last, true)}</td></tr>)}</tbody></table></Modal>}
    {link && <Modal title="Nouveau mot de passe" onClose={() => setLink(null)}><p>Envoyez ce lien à {link.u.name}, après avoir vérifié que la demande vient bien de cette personne. Il fonctionne une seule fois, pendant une heure.</p><input readOnly value={link.url} aria-label="Lien" onFocus={(e) => e.target.select()} /><button className="bt p" onClick={() => navigator.clipboard.writeText(link.url).then(() => setCopied(true), () => {})}>{copied ? "Copié" : "Copier le lien"}</button>{link.u.phone && <a className="bt" target="_blank" rel="noreferrer" href={`https://wa.me/${link.u.phone.slice(1)}?text=${encodeURIComponent(`Nafahat Hamidiya : choisissez votre nouveau mot de passe avec ce lien, valable une heure. ${link.url}`)}`}>Envoyer par WhatsApp</a>}</Modal>}
    {cancel && <Modal title="Arrêter l'abonnement" onClose={() => setCancel(null)}><p>{cancel.name} perdra l'accès premium immédiatement.</p><button className="bt p" disabled={busy} onClick={() => act(() => api("admin/subscription-cancel", { user: cancel.id })).then(() => setCancel(null))}>Arrêter l'abonnement</button></Modal>}</>;
}
function Payments() {
  const { data, load, wait } = useData("payments"), [sel, setSel] = useState<{ p: Row; ok: boolean } | null>(null), { busy, act, note } = useAct(() => { setSel(null); load(); });
  if (!data) return wait;
  const st: Record<string, [string, string]> = { pending: ["À vérifier", "wa"], paid: ["Vérifié", "ok"], rejected: ["Refusé", "no"] };
  return <><h1>Paiements Wave</h1><section className="pn tb"><table><thead><tr><th>Date</th><th>Client</th><th>Montant</th><th>Moyen</th><th>Référence</th><th>État</th><th /></tr></thead><tbody>{data.payments.map((p: Row) => <tr key={p.id}><td>{date(p.created_at, true)}</td><td>{p.name}<br /><span className="mut">{p.email}</span></td><td>{p.amount} F</td><td>{p.method === "wave" ? "Wave automatique" : "QR Code"}</td><td>{p.reference ?? ""}</td><td><span className={`tg ${st[p.status]?.[1]}`}>{p.status === "pending" && p.method === "wave" ? "En attente de Wave" : st[p.status]?.[0]}</span></td><td>{p.status === "pending" && p.method === "wave-qr" && <><button className="bt s p" onClick={() => setSel({ p, ok: true })}>Valider</button> <button className="bt s" onClick={() => setSel({ p, ok: false })}>Refuser</button></>}</td></tr>)}</tbody></table>{!data.payments.length && <p className="mut">Aucun paiement.</p>}</section>
    {sel && <Modal title={sel.ok ? "Valider le paiement" : "Refuser le paiement"} onClose={() => setSel(null)}><p>{sel.ok ? `Vérifiez dans votre compte Wave que ${sel.p.amount} F ont bien été reçus avec la référence ${sel.p.reference}. La validation ouvre un mois d'accès à ${sel.p.name}.` : `${sel.p.name} recevra une notification.`}</p><form onSubmit={(e) => { const v = fields(e); act(() => api(sel.ok ? "admin/payment-approve" : "admin/payment-reject", { ...v, id: sel.p.id })); }}>{sel.ok ? <label className="ck"><input type="checkbox" required />J'ai vu ce paiement dans Wave</label> : <label>Motif (facultatif)<input name="note" maxLength={300} /></label>}{note}<button className="bt p" disabled={busy}>{sel.ok ? "Valider le paiement" : "Refuser le paiement"}</button></form></Modal>}</>;
}
function Docs() {
  const { data, load, wait } = useData("documents"), [d, setD] = useState<Row | null>(null), [del, setDel] = useState<Row | null>(null), { busy, act, note } = useAct(() => { setD(null); setDel(null); load(); });
  if (!data) return wait;
  return <><div className="hd"><h1>Livres et articles</h1><button className="bt p" onClick={() => setD({ kind: "article" })}>Ajouter</button></div><section className="pn tb"><table><tbody>{data.documents.map((x: Row) => <tr key={x.id}><td>{x.title}<br /><span className="mut">{x.author}</span></td><td>{x.kind}</td><td><span className={`tg ${x.published ? "ok" : ""}`}>{x.published ? "Publié" : "Brouillon"}</span></td><td><button className="bt s" onClick={() => setD(x)}>Modifier</button> <button className="bt s" onClick={() => setDel(x)}>Supprimer</button></td></tr>)}</tbody></table>{!data.documents.length && <p className="mut">Aucun document.</p>}</section>
    {d && <Modal title={d.id ? "Modifier le document" : "Nouveau document"} onClose={() => setD(null)}><form onSubmit={(e) => { const v = fields(e); act(() => api("admin/document-save", { ...v, id: d.id })); }}><div className="fl"><label>Type<select name="kind" defaultValue={d.kind}><option value="article">Article</option><option value="livre">Livre</option><option value="pdf">PDF</option></select></label><label>Auteur<input name="author" defaultValue={d.author ?? ""} maxLength={120} /></label></div><label>Titre<input name="title" defaultValue={d.title} required maxLength={200} /></label><label>Résumé<textarea name="summary" rows={2} maxLength={600} defaultValue={d.summary ?? ""} /></label><label>Texte<textarea name="body" rows={7} defaultValue={d.body ?? ""} /></label><FileField name="file_url" label="Fichier PDF" value={d.file_url} accept="application/pdf" /><FileField name="cover" label="Couverture" value={d.cover} /><label className="ck"><input type="checkbox" name="published" defaultChecked={d.published} />Publier sur le site</label>{note}<button className="bt p" disabled={busy}>Enregistrer</button></form></Modal>}
    {del && <Modal title="Supprimer le document" onClose={() => setDel(null)}><p>« {del.title} » sera supprimé définitivement.</p>{note}<button className="bt p" disabled={busy} onClick={() => act(() => api("admin/document-delete", { id: del.id }))}>Supprimer</button></Modal>}</>;
}
function MediaPick({ media, onPick, placeholder = "Rechercher un contenu à ajouter" }: { media: Row[]; onPick: (m: Row) => void; placeholder?: string }) {
  const [q, setQ] = useState(""), hits = q.length > 1 ? media.filter((m) => m.status === "ready" && norm(m.title).includes(norm(q))).slice(0, 12) : [];
  return <div className="fm"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />{hits.length > 0 && <div className="pick">{hits.map((m) => <button type="button" key={m.id} onClick={() => { onPick(m); setQ(""); }}>{m.title}</button>)}</div>}</div>;
}
function Playlists() {
  const { data, load, wait } = useData("playlists"), c = useData("content"), [p, setP] = useState<Row | null>(null), { busy, act, note } = useAct(() => { setP(null); load(); });
  if (!data || !c.data) return wait ?? c.wait;
  const name = new Map<string, string>(c.data.media.map((m: Row) => [m.id, m.title]));
  return <><div className="hd"><h1>Playlists de Nafahat Hamidiya</h1><button className="bt p" onClick={() => setP({ title: "", items: [], published: true })}>Créer une playlist</button></div><section className="pn tb"><table><tbody>{data.playlists.map((x: Row) => <tr key={x.id}><td>{x.title}</td><td>{x.items.length} contenus</td><td><span className={`tg ${x.published ? "ok" : ""}`}>{x.published ? "Publiée" : "Brouillon"}</span></td><td><button className="bt s" onClick={() => setP(x)}>Modifier</button></td></tr>)}</tbody></table>{!data.playlists.length && <p className="mut">Aucune playlist.</p>}</section>
    {p && <Modal title={p.id ? "Modifier la playlist" : "Nouvelle playlist"} onClose={() => setP(null)}><label>Nom<input value={p.title} maxLength={80} onChange={(e) => setP({ ...p, title: e.target.value })} /></label><MediaPick media={c.data.media} onPick={(m) => !p.items.includes(m.id) && setP({ ...p, items: [...p.items, m.id] })} /><table><tbody>{p.items.map((id: string) => <tr key={id}><td>{name.get(id)}</td><td><button className="bt s" onClick={() => setP({ ...p, items: p.items.filter((x: string) => x !== id) })}>Retirer</button></td></tr>)}</tbody></table><label className="ck"><input type="checkbox" checked={p.published} onChange={(e) => setP({ ...p, published: e.target.checked })} />Publier sur le site</label>{note}<div className="hd"><button className="bt p" disabled={busy || !p.title.trim()} onClick={() => act(() => api("admin/playlist-save", p))}>Enregistrer</button>{p.id && <button className="bt" disabled={busy} onClick={() => act(() => api("admin/playlist-delete", { id: p.id }))}>Supprimer la playlist</button>}</div></Modal>}</>;
}
function Sync() {
  const { data, load, wait } = useData("overview"), { busy, act, note } = useAct(load), [r, setR] = useState<Row | null>(null);
  if (!data) return wait;
  return <><h1>Google Drive</h1><section className="pn"><p>Les nouveaux fichiers sont ajoutés avec leur titre et leur durée. Vos modifications sont conservées et rien n'est supprimé.</p>{note}{r && <p className="inf" role="status">{r.added} ajoutés, {r.updated} mis à jour, {r.missing} absents du Drive.{r.remaining > 0 && ` Il reste ${r.remaining} fichiers : relancez la synchronisation.`}</p>}<div><button className="bt p" disabled={busy || !data.services.drive} onClick={() => act(async () => setR(await api("admin/sync", {})))}>{busy ? "Synchronisation en cours…" : "Synchroniser maintenant"}</button></div></section>
    <section className="pn tb"><h2>Dernières synchronisations</h2><table><tbody>{data.runs.map((x: Row) => <tr key={x.id}><td>{date(x.started_at, true)}</td><td>{x.error ? <span className="tg no">Échec</span> : x.finished_at ? <span className="tg ok">Terminée</span> : <span className="tg wa">En cours</span>}</td><td>{x.finished_at && !x.error && `${x.added} ajoutés, ${x.missing} absents`}</td></tr>)}</tbody></table>{!data.runs.length && <p className="mut">Aucune synchronisation.</p>}</section></>;
}
function Settings() {
  const { data, wait } = useData("settings"), c = useData("content"), [ok, setOk] = useState(""), a = useAct(), b = useAct(), [day, setDay] = useState<Row>({});
  useEffect(() => { if (data) setDay({ a: data.settings.dailyAudio, v: data.settings.dailyVideo }); }, [data]);
  if (!data || !c.data) return wait ?? c.wait;
  const s = data.settings, title = (id: string) => c.data!.media.find((m: Row) => m.id === id)?.title;
  const pick = (k: "a" | "v", label: string, kind: string) => <div className="fm"><b>{label}</b><p className="mut">{day[k] ? title(day[k]) ?? "Contenu introuvable" : "Choix automatique, renouvelé chaque jour"} {day[k] && <button type="button" className="bt s" onClick={() => setDay({ ...day, [k]: "" })}>Automatique</button>}</p><MediaPick media={c.data!.media.filter((m: Row) => m.kind === kind)} onPick={(m) => setDay({ ...day, [k]: m.id })} placeholder="Choisir un contenu" /></div>;
  return <><h1>Réglages</h1>{ok && <p className="inf" role="status">{ok}</p>}
    <section className="pn"><form onSubmit={(e) => { const v = fields(e); setOk(""); a.act(() => api("admin/settings-save", { ...v, dailyAudio: day.a, dailyVideo: day.v })).then((x) => x && setOk("Réglages enregistrés.")); }}><h2>Mise en avant</h2>{pick("a", "Enseignement du jour", "audio")}{pick("v", "Vidéo du jour", "video")}<h2>Abonnement</h2><label className="ck"><input name="openAccess" type="checkbox" defaultChecked={s.openAccess === "1"} /> Phase d'essai : écoute complète et gratuite pour tous les inscrits</label><label className="ck"><input name="limited" type="checkbox" defaultChecked={s.limited === "1"} /> Limiter les non-abonnés à un extrait de 3 minutes par contenu</label><div className="fl"><label>Prix mensuel (FCFA)<input name="price" type="number" min={1} defaultValue={s.price} required /></label><label>E-mail de contact<input name="supportEmail" type="email" defaultValue={s.supportEmail} required /></label></div><label>Numéro WhatsApp affiché sur le site<input name="whatsapp" type="tel" defaultValue={s.whatsapp} maxLength={30} /></label><FileField name="waveQr" label="QR Code marchand Wave" value={s.waveQr} /><label>Numéro marchand Wave<input name="wavePhone" defaultValue={s.wavePhone} maxLength={30} /></label>{a.note}<button className="bt p" disabled={a.busy}>Enregistrer</button></form></section>
    <section className="pn"><h2>Notifier tous les membres</h2><form onSubmit={(e) => { const f = e.currentTarget, v = fields(e); setOk(""); b.act(() => api("admin/notify", v)).then((x) => { if (x) { setOk("Notification envoyée."); f.reset(); } }); }}><label>Titre<input name="title" required maxLength={120} /></label><label>Message<textarea name="body" rows={3} required maxLength={600} /></label><label>Lien (facultatif)<input name="link" placeholder="/collections/…" /></label>{b.note}<button className="bt p" disabled={b.busy}>Envoyer la notification</button></form></section></>;
}

const TABS: [string, string][] = [["overview", "Vue d'ensemble"], ["content", "Contenus"], ["playlists", "Playlists"], ["documents", "Livres et articles"], ["users", "Inscrits"], ["payments", "Paiements"], ["sync", "Google Drive"], ["settings", "Réglages"]];
export function Admin({ name }: { name: string }) {
  const [tab, setTab] = useState("overview"), router = useRouter();
  const View = { content: Content, playlists: Playlists, documents: Docs, users: Users, payments: Payments, sync: Sync, settings: Settings }[tab];
  return <div className="adm"><nav aria-label="Administration"><b>{name}</b>{TABS.map(([k, l]) => <button key={k} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}>{l}</button>)}<button className="out" onClick={() => api("auth/admin-logout", {}).then(() => router.refresh())}>Se déconnecter</button></nav><main>{View ? <View /> : <Overview go={setTab} />}</main></div>;
}
