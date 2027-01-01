import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { percents, streaks } from "./calc.mjs";

const days = (...counts) => counts.map((count, i) => ({ date: `d${i}`, count }));
const lengths = (d) => Object.values(streaks(d)).map((s) => s.length);
assert.deepEqual(lengths(days(1, 1, 1, 0, 1, 1)), [3, 2]);
assert.deepEqual(lengths(days(1, 0, 1, 1, 0)), [2, 2], "an empty today keeps the streak");
assert.deepEqual(lengths(days(1, 1, 0, 0)), [2, 0]);
assert.deepEqual(lengths(days(0, 0)), [0, 0]);

const split = percents([5, 4, 3, 3, 2, 1, 1].map((size, i) => ({ name: `l${i}`, size })));
assert.equal(split.reduce((n, l) => n + l.pct, 0), 100);
assert.equal(split.at(-1).name, "Other");
assert.deepEqual(percents([]), []);

const folder = fileURLToPath(new URL("cards/", import.meta.url));
const svgs = (await readdir(folder)).filter((f) => f.endsWith(".svg"));
assert.ok(svgs.length >= 14);
for (const f of svgs) {
  assert.equal((await sharp(folder + f).metadata()).format, "svg", f);
  assert.match(await readFile(folder + f, "utf8"), /class="theme second"/, `${f} must hold both themes`);
  // An animated element without its own delay would show in the wrong theme's half of the loop.
  for (const tag of (await readFile(folder + f, "utf8")).match(/<[^>]* class="(fade|pop|flip|noise|rise|draw|theme)[^>]*>/g)) assert.match(tag, /animation-delay/, f);
}
console.log(`OK: streaks, percentages and ${svgs.length} valid SVGs`);
