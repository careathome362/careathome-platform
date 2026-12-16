// Synthetic demo account passwords: one per role, kept only in the ignored .env.demo file.
import { existsSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

export const demoRoles = ["patient", "provider", "admin"];
const keyFor = (role) => `DEMO_${role.toUpperCase()}_PASSWORD`;

/** Reads per-role passwords; an older manifest with one shared DEMO_PASSWORD is still accepted. */
export function parseDemoManifest(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Z_]+)=(\S+)$/.exec(line.trim());
    if (match) values[match[1]] = match[2];
  }
  const shared = !demoRoles.some((role) => values[keyFor(role)]);
  const passwords = {};
  for (const role of demoRoles) {
    const value = values[keyFor(role)] ?? values.DEMO_PASSWORD;
    if (!value || value.length < 12 || value.length > 128)
      throw new Error("Invalid synthetic account manifest");
    passwords[role] = value;
  }
  return { passwords, shared };
}

export function newDemoPasswords() {
  return Object.fromEntries(
    demoRoles.map((role) => [role, randomBytes(24).toString("base64url")]),
  );
}

export function formatDemoManifest(passwords) {
  return (
    demoRoles.map((role) => `${keyFor(role)}=${passwords[role]}`).join("\n") +
    "\n"
  );
}

export function readDemoManifest(path = ".env.demo") {
  return existsSync(path)
    ? parseDemoManifest(readFileSync(path, "utf8"))
    : null;
}
