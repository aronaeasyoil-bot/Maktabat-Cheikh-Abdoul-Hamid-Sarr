"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { COUNTRIES, countryName, dialOf, flag, FREQUENT, showPhone } from "@/lib/countries.ts";
import type { PublicMedia } from "@/lib/server/catalog.ts";
import { useApp } from "./app.tsx";
import { Track } from "./ui.tsx";
import { LangSelect, ThemeToggle } from "./shell.tsx";
import { Icon } from "./icons.tsx";
import { WhatsAppButton } from "./whatsapp.tsx";

export function Field({ label, hint, ...p }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="field"><span>{label}</span><input {...p} />{hint && <small>{hint}</small>}</label>;
}
/** Pays et numéro : la liste native du téléphone, avec tous les pays du monde. */
export function PhoneField({ tel = "", country = "SN", required = true }: { tel?: string; country?: string | null; required?: boolean }) {
  const { t, lang } = useApp(), [iso, setIso] = useState(country || "SN"), dial = dialOf(iso);
  const all = useMemo(() => COUNTRIES.map((c) => ({ ...c, name: countryName(c.iso, lang) })).sort((a, b) => a.name.localeCompare(b.name, lang === "wo" ? "fr" : lang)), [lang]);
  const opt = (c: (typeof all)[number]) => <option key={c.iso} value={c.iso}>{c.name} (+{c.dial}) {flag(c.iso)}</option>;
  return (
    <div className="field"><label htmlFor="tel">{t.phone}</label>
      <div className="tel" dir="ltr">
        <span className="dial"><i aria-hidden="true">{flag(iso)}</i><b aria-hidden="true">+{dial}</b><Icon name="down" size={16} />
          <select name="country" aria-label={t.country} value={iso} onChange={(e) => setIso(e.target.value)}><optgroup label={t.frequent}>{FREQUENT.map((f) => opt(all.find((c) => c.iso === f)!))}</optgroup><optgroup label={t.allCountries}>{all.filter((c) => !FREQUENT.includes(c.iso)).map(opt)}</optgroup></select></span>
        <input id="tel" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required={required} maxLength={30} defaultValue={tel.startsWith(`+${dial}`) ? showPhone(tel, iso).slice(dial.length + 2) : tel} placeholder={iso === "SN" ? "77 123 45 67" : ""} />
      </div><small>{countryName(iso, lang)}</small></div>
  );
}
const Names = ({ first, last }: { first?: string | null; last?: string | null }) => {
  const { t } = useApp();
  return <div className="pair"><Field label={t.firstName} name="first" autoComplete="given-name" required minLength={2} maxLength={60} defaultValue={first ?? ""} /><Field label={t.lastName} name="last" autoComplete="family-name" required minLength={2} maxLength={60} defaultValue={last ?? ""} /></div>;
};
/** Envoi d'un formulaire avec état d'attente et message d'erreur. */
export function useSend() {
  const { err } = useApp(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const send = async (fn: () => Promise<unknown>) => { setBusy(true); setError(""); try { await fn(); return true; } catch (e) { setError(err(e)); return false; } finally { setBusy(false); } };
  return { busy, send, error, note: error && <p className="alert" role="alert">{error}</p> };
}
const values = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };

export function AuthForm({ mode }: { mode: "login" | "signup" | "forgot" | "reset" }) {
  const app = useApp(), { t, call, lang } = app, { busy, send, note } = useSend(), sp = useSearchParams();
  const [done, setDone] = useState(""), [mail, setMail] = useState(false);
  const raw = sp.get("suite") ?? "/", next = /^\/(?![\/\\])/.test(raw) ? raw : "/", keep = sp.get("suite") ? `?suite=${encodeURIComponent(next)}` : "";
  const [known, setKnown] = useState<{ iso: string; tel: string } | null>(null);
  useEffect(() => { const k = /(?:^|; )mk_known=([A-Z]{2})(\d+)/.exec(document.cookie); if (k && mode === "login") setKnown({ iso: k[1], tel: `+${k[2]}` }); }, [mode]);
  const title = { login: t.signIn, signup: t.signUp, forgot: t.forgot, reset: t.newPassword }[mode];
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    const v = values(e);
    if (mode === "login" || mode === "signup") { if (await send(() => call(`auth/${mode}`, { ...v, locale: lang }))) { await app.signedIn(); location.replace(next); } }
    else if (mode === "forgot") { if (await send(() => call("auth/forgot", v))) setDone(t.linkSent); }
    else if (await send(() => call("auth/reset", { ...v, token: location.hash.slice(1) }))) { window.history.replaceState(null, "", location.pathname); setDone(t.resetDone); }
  };
  return (
    <div className="page auth"><h1>{title}</h1>{mode === "signup" && <p className="muted">{t.signupText}</p>}
      {!app.me.accounts ? <><p className="notice">{t.accountsSoon}</p><Link className="btn ghost" href="/">{t.home}</Link></>
        : mode === "forgot" && !app.config.mail ? <><p className="notice">{t.forgotText}</p>{app.config.whatsapp ? <WhatsAppButton message={`Nafahat Hamidiya : ${t.forgot}`} /> : <a className="btn" href={`mailto:${app.config.supportEmail}?subject=${encodeURIComponent(t.forgot)}`}>{t.contact}</a>}<Link className="link" href="/connexion">{t.signIn}</Link></>
        : done ? <><p className="notice" role="status">{done}</p><Link className="btn" href="/connexion">{t.signIn}</Link></>
        : <form onSubmit={submit}>
          {mode === "signup" && <Names />}
          {(mode === "signup" || (mode === "login" && !mail)) && <PhoneField key={known?.tel} tel={known?.tel} country={known?.iso} />}
          {(mode === "forgot" || (mode === "login" && mail)) && <Field label={t.email} name="email" type="email" autoComplete="email" required dir="ltr" />}
          {mode !== "forgot" && <Field label={mode === "reset" ? t.newPassword : t.password} name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? undefined : 6} required hint={mode === "login" ? undefined : t.pwHint} dir="ltr" />}
          {mode === "signup" && <p className="muted small">{t.privacy}</p>}
          {note}<button className="btn wide" disabled={busy}>{busy ? <span className="spin" /> : mode === "forgot" ? t.sendLink : mode === "reset" ? t.save : title}</button>
          {mode === "login" && <><button type="button" className="link" onClick={() => setMail(!mail)}>{mail ? t.byPhone : t.byEmail}</button><Link className="link" href="/mot-de-passe-oublie">{t.forgot}</Link><p className="muted other">{t.noAccount}</p><Link className="btn ghost wide" href={`/inscription${keep}`}>{t.signUp}</Link></>}
          {mode === "signup" && <><p className="muted other">{t.hasAccount}</p><Link className="btn ghost wide" href={`/connexion${keep}`}>{t.signIn}</Link></>}
        </form>}
    </div>
  );
}

const day = (d: string, lang: string) => new Date(d).toLocaleDateString(lang === "wo" ? "fr" : lang, { dateStyle: "long" });

export function Profile() {
  const app = useApp(), { t, me, lang, call } = app, prof = useSend(), pw = useSend();
  const [install, setInstall] = useState<{ prompt: () => void } | null>(null), [ios, setIos] = useState(false);
  useEffect(() => {
    const w = window as unknown as { __install?: { prompt: () => void } };
    setInstall(w.__install ?? null);
    const f = () => setInstall(w.__install ?? null);
    window.addEventListener("mk-install", f);
    setIos(/iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode:standalone)").matches);
    return () => window.removeEventListener("mk-install", f);
  }, []);
  const history = app.recent.map((p) => app.media.get(p.id)).filter((m): m is PublicMedia => Boolean(m)), unread = me.notices.some((n) => !n.read);
  const status = (s: string) => (s === "paid" ? t.paid : s === "pending" ? t.pending : t.rejected);
  return (
    <div className="page profile"><h1>{me.user?.name ?? t.profile}</h1>
      {!app.ready ? <p className="muted"><span className="spin" /></p> : me.user ? <p className="muted" dir="ltr">{me.user.phone ? showPhone(me.user.phone, me.user.country) : me.user.email}</p> : <section className="box"><p>{me.accounts ? t.signupText : t.accountsSoon}</p>{me.accounts && <div className="cta"><Link className="btn" href="/inscription">{t.signUp}</Link><Link className="btn ghost" href="/connexion">{t.signIn}</Link></div>}</section>}
      <section className="box between"><div><h2>{t.subscription}</h2><p>{app.subscribed ? `${t.activeUntil} ${day(me.premiumUntil!, lang)}` : me.full ? t.fullAccess : app.config.open ? t.trial : t.inactive}</p></div><Link className={app.premium ? "btn ghost" : "btn"} href="/abonnement">{app.premium ? t.more : t.subscribe}</Link></section>
      {me.user && <section className="box"><div className="between"><h2>{t.notifications}</h2>{unread && <button className="link" onClick={async () => { app.setMe((m) => ({ ...m, notices: m.notices.map((n) => ({ ...n, read: true })) })); call("me/notices-read").catch(() => {}); }}>{t.read}</button>}</div>
        {me.notices.length ? <ul className="notices">{me.notices.map((n) => <li key={n.id} className={n.read ? "" : "new"}><b dir="auto">{n.title}</b><p dir="auto">{n.body}</p><small>{day(n.created_at, lang)}{n.link && <> · <a className="link" href={n.link}>{t.discover}</a></>}</small></li>)}</ul> : <p className="muted">{t.noticesEmpty}</p>}</section>}
      <section className="box"><div className="between"><h2>{t.history}</h2>{history.length > 0 && <button className="link" onClick={app.clearHistory}>{t.clearHistory}</button>}</div>{!me.user && history.length > 0 && <p className="muted">{t.onDevice}</p>}
        {history.length ? <ul className="tracks">{history.slice(0, 8).map((m) => <Track key={m.id} m={m} list={history} />)}</ul> : <p className="muted">{t.historyEmpty}</p>}</section>
      {me.user && <section className="box"><h2>{t.payments}</h2>{me.payments.length ? <ul className="pays">{me.payments.map((p) => <li key={p.id}><span>{day(p.created_at, lang)}</span><b>{p.amount} FCFA</b><i className={p.status}>{status(p.status)}</i></li>)}</ul> : <p className="muted">{t.paymentsEmpty}</p>}</section>}
      <section className="box"><h2>{t.settings}</h2><div className="between"><span>{t.theme}</span><ThemeToggle /></div><div className="between"><span>{t.language}</span><LangSelect /></div>
        {install && <button className="btn ghost" onClick={() => install.prompt()}>{t.install}</button>}{ios && <p className="muted"><b>{t.install}.</b> {t.installIos}</p>}</section>
      {me.user && <>
        <section className="box"><h2>{t.account}</h2><form onSubmit={async (e) => { const v = values(e); if (await prof.send(() => call("me/profile", v))) { app.say(t.saved); app.reload(); } }}><Names first={me.user.first_name ?? me.user.name.split(" ")[0]} last={me.user.last_name ?? me.user.name.split(" ").slice(1).join(" ")} /><PhoneField tel={me.user.phone ?? ""} country={me.user.country} required={!me.user.email} />{prof.note}<button className="btn ghost" disabled={prof.busy}>{t.save}</button></form></section>
        <section className="box"><h2>{t.password}</h2><form onSubmit={async (e) => { const f = e.currentTarget, v = values(e); if (await pw.send(() => call("me/password", v))) { app.say(t.saved); f.reset(); } }}><Field label={t.currentPassword} name="current" type="password" autoComplete="current-password" required /><Field label={t.newPassword} name="password" type="password" autoComplete="new-password" minLength={6} hint={t.pwHint} required />{pw.note}<button className="btn ghost" disabled={pw.busy}>{t.save}</button></form></section>
        <button className="btn ghost" onClick={async () => { await app.signOut().catch((e) => app.say(app.err(e))); location.assign("/connexion"); }}>{t.logout}</button></>}
    </div>
  );
}

export function Subscribe() {
  const app = useApp(), { t, config, me, call, lang } = app, sp = useSearchParams(), { busy, send, note } = useSend();
  const [state, setState] = useState<"" | "checking" | "paid" | "failed" | "sent">(sp.get("erreur") ? "failed" : sp.get("paiement") ? "checking" : "");
  const pid = sp.get("paiement"), { reload } = app;
  useEffect(() => {
    if (!pid || !app.logged) return;
    let n = 0, h: ReturnType<typeof setTimeout>;
    const check = async () => {
      const r = await call<{ paid: boolean }>("pay/check", { id: pid }).catch(() => null);
      if (r?.paid) { setState("paid"); return reload(); }
      if (++n < 12) h = setTimeout(check, 4000); else setState("failed");
    };
    check();
    return () => clearTimeout(h);
  }, [pid, app.logged, call, reload]);
  return (
    <div className="page sub"><h1>{t.subTitle}</h1>{app.premiumList.length > 0 && <p className="lead">{t.subText} <b dir="auto">{app.premiumList.map((c) => c.title).join(", ")}</b></p>}
      <section className="box offer">
        {me.full ? <p className="notice">{t.fullAccess}</p> : config.open && <p className="notice">{t.trial}</p>}
        {app.subscribed && <p className="ok"><Icon name="check" size={20} /> {t.activeUntil} {day(me.premiumUntil!, lang)}</p>}
        {state === "checking" && <p role="status"><span className="spin" /> {t.payChecking}</p>}{state === "paid" && <p className="notice" role="status">{t.payDone}</p>}{state === "failed" && !app.subscribed && <p className="alert" role="alert">{t.payFailed}</p>}
        {!app.ready ? <p><span className="spin" /></p> : !config.pay ? <p className="notice">{t.payClosed}</p>
          : !app.logged ? <><p>{t.needLogin}</p><Link className="btn wide" href="/inscription?suite=/abonnement">{t.signUp}</Link><Link className="btn ghost wide" href="/connexion?suite=/abonnement">{t.signIn}</Link></>
          : config.pay === "wave" ? <><button className="btn wide" disabled={busy || state === "checking"} onClick={() => send(async () => { const r = await call<{ url: string }>("pay/checkout"); location.href = r.url; })}>{busy ? <span className="spin" /> : t.payWave}</button><p className="muted">{t.payOpen}</p></>
          : state === "sent" ? <p className="notice" role="status">{t.refSent}</p>
          : <><h2>{t.payQr}</h2><p className="price"><b>{config.price}</b> {t.perMonth}</p>{config.waveQr && <img className="qr" src={config.waveQr} alt="QR Code Wave" width={240} height={240} />}{config.wavePhone && <p><b dir="ltr">{config.wavePhone}</b></p>}<p className="muted">{t.payQrText}</p>
            <form onSubmit={async (e) => { const v = values(e); if (await send(() => call("pay/claim", v))) { setState("sent"); reload(); } }}><Field label={t.waveRef} name="reference" required minLength={6} maxLength={40} autoCapitalize="characters" autoComplete="off" dir="ltr" /><button className="btn wide" disabled={busy}>{t.sendRef}</button></form></>}
        {note}</section>
    </div>
  );
}
