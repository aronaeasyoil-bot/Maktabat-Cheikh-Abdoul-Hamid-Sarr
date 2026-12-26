import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** Chiffre les emplacements des fichiers : le dépôt public ne contient ainsi aucun lien Drive exploitable. */
const key = () => {
  const k = process.env.CATALOG_KEY;
  if (!k) throw new Error("CATALOG_KEY manquante");
  return createHash("sha256").update(k).digest();
};
export function seal(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function unseal(token: string): string {
  const b = Buffer.from(token, "base64url");
  const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
