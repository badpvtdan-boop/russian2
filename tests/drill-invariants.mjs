/* Drilled-part invariants (2026-12-14) — the part-by-part lesson flow.
 * A miss comes back before a stage ends; a retried check draws fresh questions; 3 of 4 passes;
 * the mixed review covers every part; finished parts are saved and survive a sync merge.
 * Extracts the real functions from russian-trainer.html, like the other suites.
 * Run: node tests/drill-invariants.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "..", "russian-trainer.html"), "utf8");
function fn(name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("not found: " + name);
  let depth = 0, i = src.indexOf("{", start);
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") { depth--; if (depth === 0) { i++; break; } } }
  return src.slice(start, i);
}
const line = re => { const m = re.exec(src); if (!m) throw new Error("not found: " + re); return m[0]; };
const box = { S: { lessons: {} }, saved: 0 };
vm.createContext(box);
vm.runInContext(`
  function save(){ saved++; }
  function shuffle(a){ return a.slice(); }   // deterministic for the checks
  ${line(/const DR_STAGES=\[[^\]]*\];/)}
  ${line(/const DR_CHECK_N=[^;]*;/)}
  ${["lessonSteps","lessonRec","lessonDrilled","drStagesFor","drNextStage","drRequeue","drDrawCheck","drCheckPassed","drMixItems","drPartsDone","drMarkPart"].map(fn).join("\n")}
  this.api={lessonDrilled,drStagesFor,drNextStage,drRequeue,drDrawCheck,drCheckPassed,drMixItems,drPartsDone,drMarkPart,DR_CHECK_N,DR_CHECK_PASS,DR_MIX_PER_PART};
`, box);
const A = box.api;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL: " + m); } };

// the real lesson
const lessonsSrc = (() => { const m = /const\s+LESSONS\s*=\s*\[/.exec(src); let i = m.index + m[0].length - 1, d = 0;
  for (; i < src.length; i++) { const ch = src[i]; if (ch === '"' || ch === "'" || ch === "`") { const q = ch; for (i++; i < src.length; i++) { if (src[i] === "\\") { i++; continue; } if (src[i] === q) break; } continue; }
    if (ch === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i) + 1; continue; }
    if (ch === "[") d++; else if (ch === "]") { d--; if (d === 0) { i++; break; } } }
  return src.slice(m.index + m[0].length - 1, i); })();
const LESSONS = vm.runInNewContext("(" + lessonsSrc + ")");
const L = LESSONS.find(l => l.id === "instrumental-more");

// 1. The Instrumental: Jobs, Places & With Me lesson is drilled, every part runs all five stages in order.
ok(A.lessonDrilled(L), "instrumental-more is a drilled lesson");
ok(!A.lessonDrilled(LESSONS.find(l => l.id === "instrumental")), "the core Instrumental lesson keeps its old flow");
L.steps.forEach((st, i) => {
  ok(JSON.stringify(A.drStagesFor(st)) === JSON.stringify(["spot","choose","build","say","check"]), `part ${i+1}: spot → choose → build → say → check`);
  ok(A.drNextStage(st, "check") === null, `part ${i+1}: nothing after the check`);
  ok(A.drNextStage(st, "spot") === "choose" && A.drNextStage(st, "say") === "check", `part ${i+1}: stages follow on`);
});
ok(JSON.stringify(A.drStagesFor({drill:{spot:[1],check:[1]}})) === '["spot","check"]', "a part without some stages skips them");

// 2. A miss goes to the back of the queue; a right answer doesn't add anything.
ok(JSON.stringify(A.drRequeue(["a","b","c"], 0, false)) === '["a","b","c","a"]', "missed item comes round again");
ok(JSON.stringify(A.drRequeue(["a","b","c"], 1, true)) === '["a","b","c"]', "right answer: queue unchanged");
// simulate: miss everything once, then get it right — every item is answered right exactly once
{ let q = ["a","b","c"], i = 0; const seen = {}, right = {};
  while (i < q.length && i < 50) { const it = q[i]; const r = (seen[it] = (seen[it] || 0) + 1) > 1; if (r) right[it] = (right[it]||0)+1; q = A.drRequeue(q, i, r); i++; }
  ok(Object.keys(right).length === 3 && Object.values(right).every(n => n === 1), "stage ends only once every item has been answered right"); }

// 3. Mini-check: 4 drawn, 3 to pass, a retry draws ones not just used.
ok(A.DR_CHECK_N === 4 && A.DR_CHECK_PASS === 3, "check is 4 questions, 3 to pass");
ok(A.drCheckPassed(3, 4) && A.drCheckPassed(4, 4), "3 or 4 of 4 passes");
ok(!A.drCheckPassed(2, 4) && !A.drCheckPassed(0, 4) && !A.drCheckPassed(0, 0), "2 of 4 does not pass");
L.steps.forEach((st, p) => {
  const pool = st.drill.check;
  const r1 = A.drDrawCheck(pool, [], 4), r2 = A.drDrawCheck(pool, r1, 4);
  ok(r1.length === 4 && new Set(r1).size === 4, `part ${p+1}: first check is 4 different questions`);
  const freshNeeded = Math.min(4, pool.length - 4);
  ok(r2.filter(i => !r1.includes(i)).length === freshNeeded, `part ${p+1}: retry draws ${freshNeeded} fresh question(s) first`);
});
ok(A.drDrawCheck([1,2], [], 4).length === 2, "a tiny pool doesn't overrun");

// 4. Mixed review: two from every part.
const mix = A.drMixItems(L, A.DR_MIX_PER_PART);
ok(mix.length === L.steps.length * A.DR_MIX_PER_PART, "mixed review has 2 per part");
L.steps.forEach((_, p) => ok(mix.filter(x => x.pi === p).length === A.DR_MIX_PER_PART, `mixed review includes part ${p+1}`));
ok(mix.every(x => ["spot","choose","build"].includes(x.kind)), "mixed review never draws from the mini-check or say");
ok(mix.every(x => !L.test.some(t => t.q === x.it.q)), "mixed review never uses a graded-test question");

// 5. Parts done: saved, never goes backwards, capped.
box.S = { lessons: {} };
ok(A.drPartsDone(L) === 0, "fresh: no parts done");
A.drMarkPart(L, 2); ok(A.drPartsDone(L) === 2, "after part 2: 2 done");
A.drMarkPart(L, 1); ok(A.drPartsDone(L) === 2, "redoing part 1 doesn't lose part 2");
box.S.lessons[L.id].parts = 99; ok(A.drPartsDone(L) === L.steps.length, "capped at the number of parts");

// 6. Sync: the merge keeps the furthest part reached on either device.
const mergeLine = /const pt=Math\.max\(\+x\.parts\|\|0,\+y\.parts\|\|0\); if\(pt\) m\.lessons\[id\]\.parts=pt;/.test(src);
ok(mergeLine, "mergeStates keeps the most parts done from either device");

// 7. The graded test is untouched: 8 questions.
ok(L.test.length === 8, "the graded test is still 8 questions");

console.log(`Drill invariants: ${pass}/${pass + fail} passing`);
if (fail) { console.log("FAILURES"); process.exit(1); } else console.log("All green.");
