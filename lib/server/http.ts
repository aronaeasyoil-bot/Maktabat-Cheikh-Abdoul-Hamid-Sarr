import "server-only";
import { NextResponse } from "next/server";
import { ApiError } from "./db.ts";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });

export async function guard(fn: () => Promise<Response>): Promise<Response> {
  try { return await fn(); } catch (e) {
    if (e instanceof ApiError) return json({ error: e.code }, e.status);
    console.error("api_error", e instanceof Error ? e.message : e);
    return json({ error: "server_error" }, 500);
  }
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) throw new ApiError(403, "bad_origin");
}
export async function body(req: Request): Promise<Record<string, any>> {
  sameOrigin(req);
  try {
    const b = await req.json();
    if (b && typeof b === "object" && !Array.isArray(b)) return b;
  } catch {}
  throw new ApiError(400, "invalid_body");
}
export function str(v: unknown, max: number, code = "invalid_field", min = 1): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min || s.length > max) throw new ApiError(400, code);
  return s;
}
export const opt = (v: unknown, max: number) => (v == null || v === "" ? null : str(v, max));
export function email(v: unknown) {
  const s = str(v, 200, "invalid_email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new ApiError(400, "invalid_email");
  return s;
}
/** 6 caractères pour un auditeur (essais limités par numéro), 10 pour un administrateur. */
export function password(v: unknown, admin = false) {
  if (typeof v !== "string" || v.length < (admin ? 10 : 6) || v.length > 200) throw new ApiError(400, "weak_password");
  if (/^(.)\1+$/.test(v) || "01234567890123456789".includes(v) || "98765432109876543210".includes(v)) throw new ApiError(400, "weak_password");
  return v;
}
/** Adresse publique : fixée par SITE_URL, sinon celle du déploiement. */
export function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const v = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
  return v ? `https://${v}` : `http://localhost:${process.env.PORT || 3000}`;
}
/** Liens et images acceptés depuis l'administration. */
export function safeUrl(v: unknown, code = "invalid_url"): string | null {
  const s = opt(v, 500);
  if (s && !/^(https:\/\/|\/(?!\/))/.test(s)) throw new ApiError(400, code);
  return s;
}
