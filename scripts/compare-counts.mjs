// Compare two "table|rows" lists (source database vs restored copy) for the backup workflows.
// Fails when a table is missing from the restore, or when its rows differ by more than a few
// (a handful of rows can be written between counting and dumping on a live database).
import { readFileSync } from "node:fs";
const [sourceFile, restoredFile, slackArg] = process.argv.slice(2);
const slack = Number(slackArg ?? 5);
const read = (file) =>
  new Map(
    readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [name, rows] = line.split("|");
        return [name, Number(rows)];
      }),
  );
const source = read(sourceFile);
const restored = read(restoredFile);
const problems = [];
let rows = 0;
for (const [name, count] of source) {
  rows += count;
  if (!restored.has(name)) problems.push(`${name}: missing from the restore`);
  else if (Math.abs(restored.get(name) - count) > slack)
    problems.push(
      `${name}: ${count} rows live, ${restored.get(name)} restored`,
    );
}
console.log(
  `${source.size} tables and ${rows} rows checked; ${restored.size} tables restored.`,
);
if (problems.length) {
  console.error("Restore check failed:\n" + problems.join("\n"));
  process.exitCode = 1;
} else console.log("Restore check passed: every table is back with its rows.");
