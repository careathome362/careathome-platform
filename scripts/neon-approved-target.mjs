// Database scripts and fixtures may only touch CareAtHome databases listed in database/neon-target.json.
import { readFileSync } from "node:fs";

export function readTarget() {
  return JSON.parse(
    readFileSync(
      new URL("../database/neon-target.json", import.meta.url),
      "utf8",
    ),
  );
}

export function assertApprovedTarget(url, target = readTarget()) {
  // Local review mode: a PostgreSQL server on this computer only (see src/lib/database/config.ts).
  if (
    process.env.LOCAL_REVIEW_DATABASE === "1" &&
    !process.env.VERCEL &&
    ["127.0.0.1", "localhost"].includes(url.hostname) &&
    url.pathname === "/" + target.database
  )
    return;
  const hosts = Array.isArray(target.approvedHosts) ? target.approvedHosts : [];
  if (!hosts.includes(url.hostname) || url.pathname !== "/" + target.database)
    throw new Error(
      "Refusing to use an unapproved CareAtHome database target.",
    );
}
