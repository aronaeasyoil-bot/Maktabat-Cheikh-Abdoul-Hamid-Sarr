import { createHash, createHmac } from "node:crypto";

/** Stockage privé compatible S3 (Cloudflare R2). Les liens signés expirent et ne sont remis qu'aux abonnés. */
const env = () => {
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT } = process.env;
  if (!R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !(R2_ENDPOINT || R2_ACCOUNT_ID)) return null;
  return { bucket: R2_BUCKET, id: R2_ACCESS_KEY_ID, secret: R2_SECRET_ACCESS_KEY, endpoint: R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` };
};
export const hasR2 = () => env() !== null;
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (k: string | Buffer, s: string) => createHmac("sha256", k).update(s).digest();

export function presign(method: "GET" | "PUT" | "HEAD", key: string, seconds: number, now = new Date()): string {
  const c = env();
  if (!c) throw new Error("r2_unconfigured");
  const url = new URL(`${c.endpoint}/${c.bucket}/${key.split("/").map(enc).join("/")}`);
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const scope = `${stamp.slice(0, 8)}/auto/s3/aws4_request`;
  const q = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"], ["X-Amz-Credential", `${c.id}/${scope}`], ["X-Amz-Date", stamp],
    ["X-Amz-Expires", String(seconds)], ["X-Amz-SignedHeaders", "host"],
  ].map(([k, v]) => `${enc(k)}=${enc(v)}`).join("&");
  const canonical = [method, url.pathname, q, `host:${url.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", stamp, scope, createHash("sha256").update(canonical).digest("hex")].join("\n");
  const k = ["auto", "s3", "aws4_request"].reduce<Buffer>((a, s) => hmac(a, s), hmac(`AWS4${c.secret}`, stamp.slice(0, 8)));
  return `${url.origin}${url.pathname}?${q}&X-Amz-Signature=${createHmac("sha256", k).update(toSign).digest("hex")}`;
}
