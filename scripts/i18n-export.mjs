// Writes every dictionary line as a review sheet for a native Urdu speaker:
// docs/translation/urdu-review.csv (UTF-8 with BOM so spreadsheet apps show Urdu correctly).
import { mkdirSync, writeFileSync } from "node:fs";
import { en } from "../src/i18n/messages/en.ts";
import { ur } from "../src/i18n/messages/ur.ts";

const areas = {
  db: "Database messages and notifications",
  status: "Statuses",
  kind: "Document names in messages",
  doc: "Verification documents",
  cat: "Concern categories",
  decline: "Decline reasons",
  who: "Default names",
};
const cell = (value) => `"${String(value).replaceAll('"', '""')}"`;
const rows = [
  [
    "Key",
    "Where it appears",
    "English",
    "Urdu (draft)",
    "Reviewer correction",
    "Reviewer note",
  ],
];
for (const key of Object.keys(en)) {
  const prefix = key.split(/[.:]/)[0];
  rows.push([key, areas[prefix] ?? prefix, en[key], ur[key] ?? "", "", ""]);
}
mkdirSync("docs/translation", { recursive: true });
writeFileSync(
  "docs/translation/urdu-review.csv",
  "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n",
  "utf8",
);
console.log(
  `Wrote ${rows.length - 1} lines to docs/translation/urdu-review.csv`,
);
