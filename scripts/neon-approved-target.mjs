// Database scripts and fixtures may only touch CareAtHome databases listed in database/neon-target.json.
import { readFileSync } from "node:fs";

export function readTarget() {
  return JSON.parse(
    readFileSync(new URL("../database/neon-target.json", import.meta.url), "utf8"),
  );
}

export function assertApprovedTarget(url, target = readTarget()) {
  const hosts = Array.isArray(target.approvedHosts) ? target.approvedHosts : [];
  if (!hosts.includes(url.hostname) || url.pathname !== "/" + target.database)
    throw new Error("Refusing to use an unapproved CareAtHome database target.");
}
