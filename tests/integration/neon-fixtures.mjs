import { randomInt } from "node:crypto";
// Synthetic development fixture helpers. Never imported by the application.
import { Pool } from "pg";
import { betterAuth } from "better-auth";
import { authenticationOptions } from "../../src/lib/database/auth-options.ts";
import {
  applicationDatabaseConfig,
  localReviewDatabase,
} from "../../src/lib/database/config.ts";
import { withDatabaseIdentity } from "../../src/lib/database/transaction.ts";
import { createDataClient } from "../../src/lib/database/data-client.ts";
import { createHttpExecutor } from "../../src/lib/database/http.ts";
import { privateStorage } from "../../src/lib/database/storage.ts";
import { assertApprovedTarget } from "../../scripts/neon-approved-target.mjs";
const url = new URL(
  process.env.DATABASE_MIGRATION_URL ?? "postgresql://invalid",
);
assertApprovedTarget(url);
url.search = "";
const localReview = localReviewDatabase(process.env, url);
export const owner = new Pool({
  connectionString: url.toString(),
  ssl: localReview ? false : { rejectUnauthorized: true },
  max: 2,
});
const app = new Pool(applicationDatabaseConfig(process.env));
const identities = new Pool(
  applicationDatabaseConfig(
    {
      DATABASE_URL: process.env.AUTH_DATABASE_URL,
      LOCAL_REVIEW_DATABASE: process.env.LOCAL_REVIEW_DATABASE,
    },
    "careathome_auth",
  ),
);
export const auth = betterAuth(
  authenticationOptions(
    identities,
    process.env.BETTER_AUTH_SECRET,
    "http://127.0.0.1:3000",
  ),
);
for (const pool of [owner, app, identities])
  pool.on("error", () =>
    console.error(
      "An idle test connection closed; subsequent queries will acquire a new connection.",
    ),
  );
// Synthetic administrators step down when a suite ends: at most three may be active (migration 018).
const syntheticAdmins = [];
export const close = async () => {
  if (syntheticAdmins.length)
    await owner.query(
      "update public.profiles set active=false where id=any($1::uuid[])",
      [syntheticAdmins],
    );
  await Promise.all([owner.end(), app.end(), identities.end()]);
};
/** Runs SQL as a user, for database functions the app does not expose to browsers (e.g. scheduled jobs). */
export async function queryAs(id, sql, values = [], assurance = "aal2") {
  return withDatabaseIdentity(app, { userId: id, assurance }, (c) =>
    c.query(sql, values),
  );
}
export async function deniedRecordEdit(id, record) {
  try {
    await withDatabaseIdentity(app, { userId: id, assurance: "aal1" }, (c) =>
      c.query(
        "update public.session_records set observations='tampered' where id=$1",
        [record],
      ),
    );
    return { error: null };
  } catch (error) {
    return { error };
  }
}
export function clientFor(id) {
  const identity = id ? { userId: id, assurance: "aal1" } : null;
  // Local review mode reuses the app pool with the same per-query identity rules.
  const execute = localReview
    ? (sql, values) =>
        withDatabaseIdentity(app, identity, (c) => c.query(sql, values))
    : createHttpExecutor(applicationDatabaseConfig(process.env), identity);
  return {
    ...createDataClient(execute),
    storage:
      localReview || !process.env.AWS_ENDPOINT_URL_S3
        ? metadataOnlyStorage(execute, id)
        : privateStorage(execute, id),
  };
}
/**
 * Local review mode, or a machine without the storage keys (they live in Vercel): synthetic documents
 * keep their database record but no file. File storage itself is covered by `npm run test:storage`.
 */
function metadataOnlyStorage(execute, userId) {
  return {
    from: (bucket) => ({
      async upload(path, bytes, options) {
        await execute(
          "insert into storage.objects(bucket_id,name,owner_id,metadata) values($1,$2,$3,$4)",
          [
            bucket,
            path,
            userId,
            { mimetype: options.contentType, size: bytes.length },
          ],
        );
        return { data: { path }, error: null };
      },
      // The same database permission check as the real storage (row security on storage.objects);
      // there are no bytes to return, so a permitted download is an empty file.
      async download(path) {
        const failure = {
          data: null,
          error: { message: "Private document operation failed." },
        };
        try {
          const permitted = await execute(
            "select metadata from storage.objects where bucket_id=$1 and name=$2",
            [bucket, path],
          );
          return permitted.rows.length
            ? { data: new Blob([]), error: null }
            : failure;
        } catch {
          return failure;
        }
      },
    }),
  };
}
/** Pass keep=true for the long-lived demo administrator, which must stay active after the script ends. */
export async function createAccount(email, password, name, role, keep = false) {
  const { user } = await auth.api.signUpEmail({
    body: {
      email,
      password,
      name,
      accountType: role === "admin" ? "patient" : role,
      ...(role === "provider" ? { profession: "nurse" } : {}),
    },
  });
  // Professionals need a verified mobile number before approval (migration 059). 0399… is not a
  // Pakistani mobile range in use, so no real phone is ever involved.
  if (role === "provider")
    await owner.query(
      'update public.identity_users set "phoneNumber"=$2,"phoneVerified"=true where id=$1',
      [user.id, "+92399" + String(randomInt(0, 9999999)).padStart(7, "0")],
    );
  if (role === "admin") {
    if (!keep) syntheticAdmins.push(user.id);
    await owner.query("update public.profiles set role='admin' where id=$1", [
      user.id,
    ]);
    await owner.query(
      "insert into public.audit_log(actor,action,target) values($1,'synthetic_admin_provisioned',$1)",
      [user.id],
    );
  }
  return { client: clientFor(user.id), id: user.id };
}
export async function seedServices() {
  await owner.query(`insert into public.services(id,name,category,description,duration_minutes,price_minor,currency) values
    ('10000000-0000-4000-8000-000000000001','Home nursing visit','nurse','Thoughtful nursing support in your own home. Your care needs are reviewed before confirmation.',60,350000,'PKR'),
    ('10000000-0000-4000-8000-000000000002','Physiotherapy at home','physiotherapist','Personal physiotherapy with a qualified professional, with documented progress after every visit.',45,400000,'PKR') on conflict(id) do nothing`);
}
