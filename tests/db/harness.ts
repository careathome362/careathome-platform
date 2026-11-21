// In-memory PostgreSQL (PGlite) with every CareAtHome migration applied, for fast database rule tests.
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const folder = fileURLToPath(new URL("../../database/migrations/", import.meta.url));
const migrations = readdirSync(folder)
  .filter((name) => /^\d{3}_[a-z_]+\.sql$/.test(name))
  .sort();

async function apply(db: PGlite, names: string[]) {
  for (const name of names) {
    try {
      await db.exec(readFileSync(folder + name, "utf8"));
    } catch (error) {
      throw new Error(`Migration ${name} failed: ${(error as Error).message}`);
    }
  }
}

export async function freshDatabase(options: { through?: string } = {}): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto, btree_gist } });
  await db.exec("set search_path=public,extensions");
  await apply(
    db,
    migrations.filter((name) => !options.through || name <= options.through),
  );
  return db;
}

export async function applyMigrations(db: PGlite, options: { after: string }): Promise<void> {
  await apply(db, migrations.filter((name) => name > options.after));
}

/** Runs as a signed-in user (or anonymous visitor) the way the application's database identity does. */
export async function asUser<T>(
  db: PGlite,
  userId: string | null,
  run: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec(userId ? "set local role authenticated" : "set local role anon");
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      userId ? JSON.stringify({ sub: userId, aal: "aal1" }) : "",
    ]);
    return run(tx);
  });
}

export async function createAccount(
  db: PGlite,
  role: "patient" | "provider" | "admin",
  name: string,
): Promise<string> {
  const result = await db.query<{ id: string }>(
    `insert into public.identity_users(name,email,"emailVerified","accountType",profession)
     values($1,$2,true,$3,$4) returning id`,
    [
      name,
      `${randomUUID()}@careathome.test`,
      role === "provider" ? "provider" : "patient",
      role === "provider" ? "nurse" : null,
    ],
  );
  const id = result.rows[0].id;
  if (role === "admin")
    await db.query("update public.profiles set role='admin' where id=$1", [id]);
  return id;
}

export async function seedService(db: PGlite): Promise<string> {
  const result = await db.query<{ id: string }>(
    `insert into public.services(name,category,description,duration_minutes,price_minor,currency)
     values('Home nursing visit','nurse','Synthetic nursing visit for database tests.',60,350000,'PKR') returning id`,
  );
  return result.rows[0].id;
}

export async function verifiedProvider(
  db: PGlite,
  opts: { name: string; area: string; serviceId: string; availableFrom: Date; availableTo: Date },
): Promise<string> {
  const id = await createAccount(db, "provider", opts.name);
  await db.query(
    `update public.provider_profiles set public_name=$2,qualifications='Synthetic qualification',
     experience_years=6,specialisation='Home nursing',areas=array[$3]::text[],bio='Synthetic profile',
     verification='Verified' where id=$1`,
    [id, opts.name, opts.area],
  );
  await db.query("insert into public.provider_services(provider_id,service_id) values($1,$2)", [
    id,
    opts.serviceId,
  ]);
  await db.query(
    `insert into public.credentials(provider_id,object_path,expires_on,reviewed_at)
     values($1,$2,current_date+365,now())`,
    [id, `${id}/${randomUUID()}.pdf`],
  );
  await db.query(
    "insert into public.availability(provider_id,starts_at,ends_at) values($1,$2,$3)",
    [id, opts.availableFrom.toISOString(), opts.availableTo.toISOString()],
  );
  return id;
}

export function hoursFromNow(h: number): Date {
  return new Date(Date.now() + h * 3600000);
}

/** A Karachi (UTC+5) wall-clock time on the next given ISO weekday, at least `minDays` ahead. */
export function karachiOn(isoWeekday: number, hour: number, minDays = 3): Date {
  const d = new Date(Date.now() + minDays * 86400000);
  for (let i = 0; i < 8; i++) {
    const local = new Date(d.getTime() + 5 * 3600000);
    const dow = local.getUTCDay() === 0 ? 7 : local.getUTCDay();
    if (dow === isoWeekday)
      return new Date(`${local.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00:00+05:00`);
    d.setTime(d.getTime() + 86400000);
  }
  throw new Error("unreachable");
}
