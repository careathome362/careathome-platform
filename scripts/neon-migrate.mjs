import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Pool } from "pg";
import { assertApprovedTarget } from "./neon-approved-target.mjs";

const url = new URL(
  process.env.DATABASE_MIGRATION_URL || "postgresql://invalid",
);
assertApprovedTarget(url);
url.search = "";
const pool = new Pool({
  connectionString: url.toString(),
  // Local review mode (a loopback database, approved above) has no TLS; Neon always uses verified TLS.
  ssl:
    process.env.LOCAL_REVIEW_DATABASE === "1" &&
    ["127.0.0.1", "localhost"].includes(url.hostname)
      ? false
      : { rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 10000,
});
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(7400152026)");
  const exists = await client.query(
    "select to_regclass('public.careathome_migrations') as ledger",
  );
  if (!exists.rows[0].ledger) {
    const existing = await client.query(
      "select tablename from pg_tables where schemaname='public'",
    );
    if (existing.rows.length)
      throw new Error(
        "Unrecognised database contents; refusing initial migration.",
      );
  }
  if (!process.argv.includes("--apply")) {
    console.log(
      "Development target verified. Pass --apply to apply reviewed migrations.",
    );
    await client.query("ROLLBACK");
  } else {
    await client.query(
      "create table if not exists public.careathome_migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())",
    );
    await client.query(
      "revoke all on public.careathome_migrations from public",
    );
    await client.query(
      "alter table public.careathome_migrations add column if not exists canonical_sha256 text",
    );
    await client.query("SET LOCAL search_path=public,extensions");
    const folder = new URL("../database/migrations/", import.meta.url);
    for (const name of (await readdir(folder))
      .filter((n) => /^\d{3}_[a-z_]+\.sql$/.test(n))
      .sort()) {
      const sql = await readFile(new URL(name, folder), "utf8");
      // Git/Windows can convert LF to CRLF without changing SQL. Preserve old
      // ledger hashes, accepting only exact content with either newline encoding.
      const canonicalSql = sql.replace(/\r\n/g, "\n");
      const digest = (value) =>
        createHash("sha256").update(value).digest("hex");
      const hash = digest(canonicalSql);
      const equivalentHashes = new Set([
        digest(sql),
        hash,
        digest(canonicalSql.replace(/\n/g, "\r\n")),
      ]);
      const prior = await client.query(
        "select sha256,canonical_sha256 from public.careathome_migrations where name=$1",
        [name],
      );
      if (prior.rows.length) {
        if (
          prior.rows[0].canonical_sha256
            ? prior.rows[0].canonical_sha256 !== hash
            : !equivalentHashes.has(prior.rows[0].sha256)
        )
          throw new Error("Previously applied migration was edited: " + name);
        // Pin canonical content only after the historical bytes are verified.
        // This also preserves older migrations with mixed LF/CRLF newlines.
        if (!prior.rows[0].canonical_sha256)
          await client.query(
            "update public.careathome_migrations set canonical_sha256=$2 where name=$1",
            [name, hash],
          );
        continue;
      }
      await client.query(sql);
      await client.query(
        "insert into public.careathome_migrations(name,sha256,canonical_sha256) values($1,$2,$2)",
        [name, hash],
      );
      console.log("Applied " + name);
      // PostgreSQL cannot use a new enum value in the transaction that added it, so commit such a
      // migration (with its ledger row) before the next one runs.
      if (/alter\s+type\s+[\w."]+\s+add\s+value/i.test(canonicalSql)) {
        await client.query("COMMIT");
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(7400152026)");
        await client.query("SET LOCAL search_path=public,extensions");
        console.log("Committed " + name + " (new enum values).");
      }
    }
    await client.query("COMMIT");
    console.log("Development migrations committed.");
  }
} catch (error) {
  await client.query("ROLLBACK");
  // SQL errors can contain clinical values; this target contains synthetic fixtures only.
  console.error("Migration rolled back:", error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
