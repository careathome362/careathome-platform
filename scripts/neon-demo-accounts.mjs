import { existsSync, renameSync, rmSync, writeFileSync } from "node:fs";
import {
  auth,
  createAccount,
  owner,
  seedServices,
  close,
} from "../tests/integration/neon-fixtures.mjs";
import {
  demoRoles,
  formatDemoManifest,
  newDemoPasswords,
  readDemoManifest,
} from "./demo-manifest.mjs";

// Each synthetic account has its own password, so sharing the patient login never reveals the admin login.
// Pass --rotate to replace the passwords of existing demo accounts (older installs shared one password).
const names = {
  patient: "Ayesha - Demo Patient",
  provider: "Sara Ahmed - Demo Nurse",
  admin: "Demo Administrator",
};
const rotate = process.argv.includes("--rotate");
const manifest = readDemoManifest();
try {
  await seedServices();
  const ids = {};
  for (const role of demoRoles) {
    const existing = await owner.query(
      "select id from public.identity_users where email=$1",
      [role + "@careathome.test"],
    );
    ids[role] = existing.rows[0]?.id ?? null;
  }
  if (rotate) {
    const next = newDemoPasswords();
    writeFileSync(".env.demo.next", formatDemoManifest(next), { flag: "w" });
    const hasher = (await auth.$context).password;
    const client = await owner.connect();
    try {
      await client.query("begin");
      for (const role of demoRoles) {
        if (!ids[role]) continue;
        await client.query(
          'update public.identity_accounts set password=$1,"updatedAt"=now() where "userId"=$2 and "providerId"=\'credential\'',
          [await hasher.hash(next[role]), ids[role]],
        );
        await client.query(
          'delete from public.identity_sessions where "userId"=$1',
          [ids[role]],
        );
        await client.query(
          "delete from private.trusted_email_devices where actor=$1",
          [ids[role]],
        );
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      rmSync(".env.demo.next", { force: true });
      throw error;
    } finally {
      client.release();
    }
    renameSync(".env.demo.next", ".env.demo");
    for (const role of demoRoles)
      if (!ids[role])
        await createAccount(
          role + "@careathome.test",
          next[role],
          names[role],
          role,
          true,
        );
    console.log(
      "Demo passwords replaced; each account now has its own password in ignored .env.demo. Existing sessions and remembered devices were signed out.",
    );
  } else {
    const passwords = manifest?.passwords ?? newDemoPasswords();
    if (!existsSync(".env.demo"))
      writeFileSync(".env.demo", formatDemoManifest(passwords), { flag: "wx" });
    for (const role of demoRoles)
      if (!ids[role])
        await createAccount(
          role + "@careathome.test",
          passwords[role],
          names[role],
          role,
          true,
        );
    console.log(
      manifest?.shared
        ? "Synthetic accounts ready. They still share one older password; run again with --rotate to give each its own."
        : "Synthetic patient/provider/admin accounts ready. Each password remains in ignored .env.demo.",
    );
  }
} finally {
  await close();
}
