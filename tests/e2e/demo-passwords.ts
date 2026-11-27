// @ts-expect-error Operational script is intentionally executable JavaScript.
import { readDemoManifest } from "../../scripts/demo-manifest.mjs";

/** Each synthetic demo account has its own password in the ignored .env.demo file. */
export function demoPassword(role: string): string {
  const manifest = readDemoManifest();
  if (!manifest) throw new Error("Run npm.cmd run local:seed-accounts first");
  const password = manifest.passwords[role];
  if (typeof password !== "string") throw new Error("Unknown demo role");
  return password;
}
