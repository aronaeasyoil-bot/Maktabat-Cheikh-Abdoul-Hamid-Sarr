/** Enregistre la clé d'accès R2, collée par le propriétaire, dans .env.local et dans Vercel. Rien n'est affiché ni envoyé ailleurs. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { presign } from "../lib/server/r2.ts";

const [account, bucket] = process.argv.slice(2);
if (!account || !bucket) { console.error("Usage : node scripts/r2-keys.ts <compte Cloudflare> <bucket>"); process.exit(1); }
const rl = createInterface({ input: process.stdin, output: process.stdout });
const id = (await rl.question("\n1. Collez « Access Key ID », puis Entree : ")).trim();
const secret = (await rl.question("2. Collez « Secret Access Key », puis Entree : ")).trim();
rl.close();
console.clear();
const values: Record<string, string> = { R2_ACCOUNT_ID: account, R2_BUCKET: bucket, R2_ACCESS_KEY_ID: id, R2_SECRET_ACCESS_KEY: secret };
Object.assign(process.env, values);
delete process.env.R2_ENDPOINT;
console.log("Verification de la cle...");
const key = "essai/cle.txt";
const put = id && secret ? await fetch(presign("PUT", key, 120), { method: "PUT", body: "ok" }).catch(() => null) : null;
const get = put?.ok ? await fetch(presign("GET", key, 120)) : null;
if (!get?.ok || (await get.text()) !== "ok") { console.error(`Cette cle ne fonctionne pas (${put?.status ?? "vide"}). Rien n'a ete enregistre. Relancez et recopiez les deux valeurs.`); process.exit(1); }

const file = ".env.local";
const kept = (existsSync(file) ? readFileSync(file, "utf8") : "").split(/\r?\n/).filter((l) => l && !Object.keys(values).some((k) => l.startsWith(`${k}=`)));
writeFileSync(file, [...kept, ...Object.entries(values).map(([k, v]) => `${k}=${v}`), ""].join("\n"));
let bad = 0;
for (const [k, v] of Object.entries(values)) for (const env of ["preview", "production"]) {
  const r = spawnSync(`npx vercel env add ${k} ${env} ${env === "preview" ? '""' : ""} --yes --force`, { shell: true, input: v, stdio: ["pipe", "ignore", "ignore"] });
  if (r.status !== 0) { bad++; console.error(`Non enregistre dans Vercel : ${k} (${env})`); }
}
console.log(bad ? "Cle enregistree sur l'ordinateur, mais pas entierement dans Vercel." : "\nTermine. Vous pouvez fermer cette fenetre et prevenir Claude.");
