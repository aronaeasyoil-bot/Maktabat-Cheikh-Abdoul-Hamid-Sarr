/**
 * Crée ou réinitialise un administrateur. Le mot de passe est saisi au clavier et n'est jamais enregistré en clair.
 * Usage : node --env-file=.env.local scripts/create-admin.ts adresse@exemple.com "Nom"
 */
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";

const [email, name = "Administrateur"] = process.argv.slice(2);
if (!email?.includes("@")) { console.error("Indiquez l'adresse e-mail de l'administrateur."); process.exit(1); }
let password = process.env.ADMIN_NEW_PASSWORD ?? "";
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question("Nouveau mot de passe (12 caractères minimum, visible à l'écran) : ");
  rl.close();
}
if (password.length < 12) { console.error("Mot de passe trop court."); process.exit(1); }
const salt = randomBytes(16);
const hash = `scrypt$${salt.toString("base64url")}$${scryptSync(password.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("base64url")}`;
const SQL = `insert into users (id,email,name,password_hash,role) values ($1,$2,$3,$4,'admin')
  on conflict (email) do update set password_hash=excluded.password_hash,role='admin',disabled=false`;
const args = [randomUUID(), email.toLowerCase(), name, hash];
const drop = "delete from sessions where user_id=(select id from users where email=$1)";
if (process.env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect(); await c.query(SQL, args); await c.query(drop, [args[1]]); await c.end();
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const c = new PGlite(process.env.MAKTABAT_PGLITE_DIR!);
  await c.query(SQL, args); await c.query(drop, [args[1]]); await c.close();
}
console.log("Administrateur prêt : connectez-vous sur /admin.");
