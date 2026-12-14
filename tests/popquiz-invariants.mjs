/* Pop-quiz reaction invariants (2026-12-14).
 * The result screen's reaction comes from the score band, "better than yesterday" appears only
 * when it is true, and the per-day score log merges across devices without losing a day.
 * Extracts the real functions from russian-trainer.html, like the other suites.
 * Run: node tests/popquiz-invariants.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "..", "russian-trainer.html"), "utf8");
function extract(name, kw="function ") {
  const start = src.indexOf(kw + name + (kw==="function "?"(":"="));
  if (start < 0) throw new Error("not found: " + name);
  if (kw !== "function ") { const end = src.indexOf("];", start); return src.slice(start, end + 2); }
  let depth = 0, i = src.indexOf("{", start);
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") { depth--; if (depth === 0) { i++; break; } } }
  return src.slice(start, i);
}
const box = { S: {}, saved: 0, TODAY: "2026-12-14" };
vm.createContext(box);
vm.runInContext(`
  function today(){ return TODAY; }
  function save(){ saved++; }
  ${extract("daysAdd")}
  ${extract("PQ_BANDS", "const ")}
  ${["pqBand","pqReaction","pqMergeLog","pqPrevious","pqRecordAndCompare"].map(n=>extract(n)).join("\n")}
  this.api={pqBand,pqReaction,pqMergeLog,pqPrevious,pqRecordAndCompare,PQ_BANDS};
`, box);
const A = box.api;
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log("FAIL: " + msg); } }

// 1. Bands: every score lands in exactly the band it should, and "Nice" is gone.
const want = p => p===100?100 : p>=80?80 : p>=60?60 : p>=40?40 : 0;
for (let p = 0; p <= 100; p++) ok(A.pqBand(p).min === want(p), `score ${p}% → band ${want(p)}`);
ok(!/Nice — /.test(extract("pqResult")), "the result screen no longer says 'Nice —'");
// 2. Every reaction in a band is reachable, and a bad score never gets a good-score reaction.
for (const b of A.PQ_BANDS) {
  const seen = new Set();
  for (let r = 0; r < 1; r += 0.01) seen.add(A.pqReaction(b.min, r)[0]);
  ok(seen.size === b.says.length, `band ${b.min}: all ${b.says.length} reactions reachable`);
  ok(A.pqReaction(b.min, 0.999999)[0] !== undefined, `band ${b.min}: top of random range is safe`);
}
const good = new Set(A.PQ_BANDS.filter(b=>b.min>=80).flatMap(b=>b.says.map(s=>s[0])));
for (let p = 0; p < 60; p++) for (let r = 0; r < 1; r += 0.1) ok(!good.has(A.pqReaction(p, r)[0]), `${p}% never praised as strong`);
// 3. Every reaction carries its English.
for (const b of A.PQ_BANDS) for (const s of b.says) ok(s.length === 2 && s[0] && s[1], `"${s[0]}" has English`);

// 4. Better than yesterday: only when strictly better.
function run(log, pct) { box.S = { pqLog: JSON.parse(JSON.stringify(log)) }; const line = A.pqRecordAndCompare(pct); return { line, log: box.S.pqLog }; }
ok(run({}, 50).line === "", "first ever quiz: no comparison");
ok(/yesterday/.test(run({"2026-12-13": 50}, 75).line), "75 after yesterday's 50 → better than yesterday");
ok(run({"2026-12-13": 75}, 75).line === "", "equal to yesterday → nothing");
ok(run({"2026-12-13": 90}, 60).line === "", "worse than yesterday → nothing");
const gap = run({"2026-12-10": 40}, 70).line;
ok(/last time/.test(gap) && !/yesterday/.test(gap), "a gap of days says 'last time', not 'yesterday'");
ok(run({"2026-12-13": 50, "2026-12-14": 90}, 60).line.includes("50%"), "a second quiz today compares with the previous day, not today's earlier one");
ok(run({"2026-12-14": 90}, 60).log["2026-12-14"] === 90, "today keeps its best score");
ok(run({"2026-12-14": 40}, 60).log["2026-12-14"] === 60, "a better retake raises today's score");
box.S = {}; A.pqRecordAndCompare(80); ok(box.S.pqLog && box.S.pqLog["2026-12-14"] === 80, "a save with no log yet gets one");

// 5. Merge across devices: union of days, best per day, junk ignored, order doesn't matter.
const m = A.pqMergeLog({"2026-12-01": 50, "2026-12-02": 80}, {"2026-12-02": 60, "2026-12-03": 100});
ok(JSON.stringify(m) === JSON.stringify({"2026-12-01":50,"2026-12-02":80,"2026-12-03":100}), "merge: union, best per day");
ok(JSON.stringify(A.pqMergeLog(undefined, null)) === "{}", "merge: missing logs → empty");
ok(JSON.stringify(A.pqMergeLog({"2026-12-01":"x"}, {})) === "{}", "merge: a non-number is dropped");
ok(JSON.stringify(A.pqMergeLog({"a":1,"b":2},{"b":3})) === JSON.stringify(A.pqMergeLog({"b":3},{"a":1,"b":2})), "merge: same result either way round");
ok(A.pqMergeLog({"2026-12-01":0},{})["2026-12-01"] === 0, "merge: a 0% day is kept");

console.log(`Pop-quiz invariants: ${pass}/${pass + fail} passing`);
if (fail) { console.log("FAILURES"); process.exit(1); } else console.log("All green.");
