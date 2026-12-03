/* Immersion (tough-word sessions) invariants for russian-trainer.html.
 *
 * Covers: the hand-written word profiles are well formed and match the deck; which words make
 * the list and when they leave it; the baseline a session records and how two devices merge it;
 * gap-fill parsing; grouping into chunks; the final round's scheduling; and, statically, that
 * nothing in the immersion code writes to the drill's schedule. Like the other suites, the real
 * code is extracted from the shipped HTML and run in a Node vm.
 *
 * Run: node tests/immersion-invariants.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "..", "russian-trainer.html"), "utf8");

/* strings: skip double-quoted strings while matching — for data literals, whose text may hold
   brackets. Off for functions, where a regex can hold a lone quote (norm() does). */
function matchBlock(start, open, close, strings) {
  const o = src.indexOf(open, start);
  let depth = 0, i = o;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (strings && ch === '"') { i++; while (src[i] !== '"') { if (src[i] === "\\") i++; i++; } continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(start, i);
}
function extractFn(name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("function not found: " + name);
  return matchBlock(start, "{", "}");
}
function extractConst(name, open, close) {
  const start = src.indexOf("const " + name + " ");
  const start2 = start >= 0 ? start : src.indexOf("const " + name + "=");
  if (start2 < 0) throw new Error("const not found: " + name);
  return matchBlock(start2, open, close, true) + ";";
}
const scalar = name => new RegExp("const " + name + "\\s*=\\s*(\\d+)").exec(src)[0] + ";";

const FNS = ["norm", "lev", "stripStress", "talkWords", "talkStem", "talkTokenHas", "noteLabel",
  "immGraduated", "immSince", "immLapseRate", "immCandidates", "immGraduates", "immRecord", "immMergeWord",
  "immCloze", "immChunks", "immFormats", "immBlitzNext", "immBracket", "immProfile",
  "immTokens", "immTileKey", "immBuildSources", "immBuildCheck"];
const code = [
  extractConst("DECK", "[", "]"),
  "const DECK_BY_ID = Object.fromEntries(DECK.map(w=>[w.id,w]));",
  extractConst("THEMES", "[", "]"),
  ...["IMM_N", "IMM_MIN_LAPSES", "IMM_GRAD_REVIEWS", "IMM_STREAK", "IMM_BLITZ_CAP", "IMM_CHUNK"].map(scalar),
  extractConst("IMM_PROFILES", "{", "}"),
  ...FNS.map(extractFn),
  "this.X = {DECK, DECK_BY_ID, IMM_PROFILES, IMM_N, IMM_MIN_LAPSES, IMM_GRAD_REVIEWS, IMM_STREAK, IMM_BLITZ_CAP, IMM_CHUNK};",
].join("\n");
const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const X = Object.assign({}, sandbox, sandbox.X);

let pass = 0, fail = 0; const fails = [];
function check(name, cond) { if (cond) pass++; else { fail++; fails.push(name); } }

/* ---- 1. The written profiles ---- */
const ids = Object.keys(X.IMM_PROFILES).map(Number);
check("profiles: there are written profiles", ids.length >= 10);
ids.forEach(id => {
  const p = X.IMM_PROFILES[id], w = X.DECK_BY_ID[id], tag = "profile " + id + ": ";
  check(tag + "is a deck word", !!w);
  if (!w) return;
  check(tag + "stressed form is the deck word", X.stripStress(p.stress) === w.ru);
  check(tag + "has a group", typeof p.group === "string" && p.group.length > 0);
  check(tag + "has a gloss", typeof p.gloss === "string" && p.gloss.length > 0);
  check(tag + "has what it's built from", Array.isArray(p.parts) && p.parts.length >= 2 && p.parts.every(x => x.length === 2));
  check(tag + "has forms and grammar", p.forms.length >= 2 && p.grammar.length >= 1);
  check(tag + "has phrases", p.phrases.length >= 3 && p.phrases.every(x => x.length === 2 && x[0] && x[1]));
  check(tag + "has at least five sentences", p.sentences.length >= 5);
  p.sentences.forEach((s, i) => {
    check(tag + "sentence " + i + " marks exactly one gap", (s[0].match(/\[/g) || []).length === 1 && (s[0].match(/\]/g) || []).length === 1);
    const z = X.immCloze(s[0]);
    check(tag + "sentence " + i + " gap is not empty", !!z.target && z.target.trim().length > 0);
    check(tag + "sentence " + i + " has an English line", typeof s[1] === "string" && s[1].length > 0);
  });
  check(tag + "no sentence twice", new Set(p.sentences.map(s => s[0])).size === p.sentences.length);
  check(tag + "no two sentences share an English line", new Set(p.sentences.map(s => s[1])).size === p.sentences.length);
  const t = p.trap;
  check(tag + "trap is complete", !!t && t.en && t.right && Array.isArray(t.wrong) && t.wrong.length >= 2 && t.why);
  if (t) {
    check(tag + "trap's right answer is not among the wrong ones", !t.wrong.includes(t.right));
    check(tag + "trap's wrong answers differ", new Set(t.wrong).size === t.wrong.length);
  }
  check(tag + "stress marks only on vowels",
    [p.stress, ...p.sentences.map(s => s[0]), ...p.phrases.map(x => x[0]), t && t.right].filter(Boolean)
      .every(s => [...s.normalize("NFC").matchAll(/(.)́/g)].every(m => /[аеёиоуыэюяАЕЁИОУЫЭЮЯ]/.test(m[1]))));
});

/* ---- 2. Which words make the list ---- */
const C = (lapses, reps, extra = {}) => Object.assign({ box: 1, due: "2026-12-01", lapses, reps, introduced: true }, extra);
(function candidates() {
  const cards = { 639: C(33, 63), 644: C(32, 57), 26: C(18, 49), 939: C(18, 36), 1: C(4, 20), 2: C(40, 50, { introduced: false }) };
  const list = X.immCandidates(cards, {});
  check("list: most lapses first", list[0] === 639 && list[1] === 644);
  check("list: a tie goes to the higher lapse rate", list.indexOf(939) < list.indexOf(26));
  check("list: under the lapse floor stays off", !list.includes(1));
  check("list: words never introduced stay off", !list.includes(2));
  const many = {}; X.DECK.slice(0, 30).forEach((w, i) => { many[w.id] = C(10 + i, 40); });
  check("list: capped at IMM_N", X.immCandidates(many, {}).length === X.IMM_N);
  check("list: ids are numbers", X.immCandidates(cards, {}).every(x => typeof x === "number"));
})();

/* ---- 3. Graduating: only clean drill reviews after the last immersion count ---- */
(function graduation() {
  const rec = X.immRecord(null, C(33, 63), "2026-12-03");
  check("record: baseline taken from the card", rec.lapsesAt === 33 && rec.repsAt === 63 && rec.n === 1 && rec.first === "2026-12-03" && rec.last === "2026-12-03");
  check("graduate: nothing yet right after the session", !X.immGraduated(C(33, 63), rec));
  check("graduate: two clean reviews is not enough", !X.immGraduated(C(33, 65), rec));
  check("graduate: three clean reviews graduates", X.immGraduated(C(33, 66), rec));
  check("graduate: a slip in between blocks it", !X.immGraduated(C(34, 70), rec));
  const s = X.immSince(C(34, 70), rec);
  check("since: counts reviews and slips", s.reviews === 7 && s.slips === 1);
  const again = X.immRecord(rec, C(34, 70), "2026-12-10");
  check("record: a second session moves the baseline", again.lapsesAt === 34 && again.repsAt === 70 && again.n === 2);
  check("record: ...and keeps the first date", again.first === "2026-12-03" && again.last === "2026-12-10");
  check("graduate: measured from the new baseline", X.immGraduated(C(34, 73), again) && !X.immGraduated(C(34, 72), again));
  const cards = { 639: C(33, 66), 644: C(32, 57) };
  const recs = { 639: rec };
  check("list: a graduate leaves the list", !X.immCandidates(cards, recs).includes(639) && X.immCandidates(cards, recs).includes(644));
  check("graduates: listed separately", X.immGraduates(cards, recs).join() === "639");
  check("list: a graduate that slips again comes back", X.immCandidates({ 639: C(34, 67) }, recs).includes(639));
  check("graduate: no record, no graduation", !X.immGraduated(C(5, 100), undefined));
})();

/* ---- 4. Two devices ---- */
(function merge() {
  const a = { first: "2026-12-01", last: "2026-12-03", n: 2, lapsesAt: 30, repsAt: 60 };
  const b = { first: "2026-11-28", last: "2026-12-05", n: 1, lapsesAt: 31, repsAt: 64 };
  const m = X.immMergeWord(a, b);
  check("merge: later session's baseline wins", m.last === "2026-12-05" && m.lapsesAt === 31 && m.repsAt === 64);
  check("merge: count is the max", m.n === 2);
  check("merge: first is the earliest", m.first === "2026-11-28");
  check("merge: symmetric", JSON.stringify(X.immMergeWord(b, a)) === JSON.stringify(m));
  check("merge: one side only is kept", X.immMergeWord(a, undefined).repsAt === 60 && X.immMergeWord(undefined, b).repsAt === 64);
  const c = Object.assign({}, a, { repsAt: 61 });
  check("merge: same day, the later baseline wins", X.immMergeWord(a, c).repsAt === 61 && X.immMergeWord(c, a).repsAt === 61);
  check("sync: blank() carries immersion", /immersion:\{\}/.test(extractFn("blank")));
  check("sync: mergeStates() merges immersion per word", /m\.immersion\[id\]\s*=\s*immMergeWord\(/.test(extractFn("mergeStates")));
})();

/* ---- 5. Gap-fill parsing ---- */
(function cloze() {
  const z = X.immCloze("Я написа́л [заявле́ние] на о́тпуск.");
  check("cloze: before / target / after", z.before === "Я написа́л " && z.target === "заявле́ние" && z.after === " на о́тпуск.");
  check("cloze: plain sentence has no brackets", z.plain === "Я написа́л заявле́ние на о́тпуск.");
  check("cloze: a gap at the start", X.immCloze("[Выздора́вливай]! Мы по тебе́ скуча́ем.").target === "Выздора́вливай");
  check("cloze: no gap → no target", X.immCloze("Привет").target === null && X.immCloze("Привет").plain === "Привет");
})();

/* ---- 6. Chunks ---- */
(function chunks() {
  const g = { 1: "A", 2: "A", 3: "A", 4: "B", 5: "B", 6: "B", 7: "C", 8: "C", 9: "C", 10: "C" };
  const ch = X.immChunks([1, 4, 7, 2, 5, 8, 3, 6, 9, 10], id => g[id]);
  check("chunks: one per group here", ch.length === 3);
  check("chunks: a group stays together", ch[0].join() === "1,2,3" && ch[1].join() === "4,5,6" && ch[2].join() === "7,8,9,10");
  check("chunks: never over IMM_CHUNK", X.immChunks([1, 2, 3, 4, 5, 6], () => "same").every(c => c.length <= X.IMM_CHUNK));
  check("chunks: small groups pack together", X.immChunks([1, 2, 3], id => "g" + id).length === 1);
  const all = X.immChunks([1, 4, 7, 2, 5, 8, 3, 6, 9, 10], id => g[id]).flat();
  check("chunks: every word exactly once", all.length === 10 && new Set(all).size === 10);
  const real = X.immChunks(ids, id => X.IMM_PROFILES[id].group);
  check("chunks: the written profiles fall into groups of 2–4", real.every(c => c.length >= 2 && c.length <= X.IMM_CHUNK));
})();

/* ---- 7. Formats and the final round ---- */
(function formats() {
  check("formats: a written profile gets gap-fill and building", ids.every(id => X.immFormats(X.IMM_PROFILES[id]).join() === "cloze,build"));
  check("formats: nothing to build from → pick the meaning", X.immFormats({ sentences: [] }).join() === "mean");
  check("formats: a trap alone is enough to build", X.immFormats({ sentences: [], trap: { en: "x", right: "Здесь ую́тно.", wrong: ["Здесь ую́тный."] } }).join() === "build");
  const lean = X.immProfile(X.DECK.find(x => x.ru === "человек").id);
  check("formats: a deck-only word gets the gap-fill (its example has no English to build from)", X.immFormats(lean).join() === "cloze");
})();

/* ---- 8a. Build the sentence ---- */
(function build() {
  check("tiles: punctuation off, first word lower-cased", X.immTokens("Она́ подала́ заявле́ние в понеде́льник.").join("|") === "она́|подала́|заявле́ние|в|понеде́льник");
  check("tiles: a comma inside is dropped too", X.immTokens("Мы зараба́тываем ме́ньше, чем ра́ньше.").join("|") === "мы|зараба́тываем|ме́ньше|чем|ра́ньше");
  check("tiles: a capital later in the sentence stays", X.immTokens("Легко́ ли устро́иться на рабо́ту в Москве́?").includes("Москве́"));
  check("tiles: a lone dash is not a tile", X.immTokens("Мой руководи́тель — о́чень споко́йный.").length === 4);
  const ans = X.immTokens("Она́ руководи́т больши́м отде́лом.");
  check("check: the sentence as written is right and exact", JSON.stringify(X.immBuildCheck(ans, ans)) === JSON.stringify({ ok: true, exact: true }));
  check("check: right words in another order still count", (r => r.ok && !r.exact)(X.immBuildCheck(["больши́м", "отде́лом", "она́", "руководи́т"], ans)));
  check("check: stress marks don't matter", X.immBuildCheck(ans.map(X.stripStress), ans).exact);
  check("check: a spare tile in place of the right form is wrong", !X.immBuildCheck(["она́", "руководи́т", "больши́м", "отде́л"], ans).ok);
  check("check: too few tiles is wrong", !X.immBuildCheck(ans.slice(0, 3), ans).ok);
  let srcN = 0, spareN = 0;
  ids.forEach(id => {
    const p = X.IMM_PROFILES[id], src = X.immBuildSources(p), tag = "build " + id + ": ";
    check(tag + "one source per sentence plus the trap", src.length === p.sentences.length + 1);
    src.forEach((s, i) => {
      srcN++; spareN += s.spare.length;
      const have = new Set(X.immTokens(s.ru).map(X.immTileKey));
      check(tag + "source " + i + " has an English prompt", !!s.en);
      check(tag + "source " + i + " spare tiles are not in the answer", s.spare.every(t => !have.has(X.immTileKey(t))));
      check(tag + "source " + i + " at most two spare tiles, all different", s.spare.length <= 2 && new Set(s.spare.map(X.immTileKey)).size === s.spare.length);
      check(tag + "source " + i + " a spare tile can't complete the sentence by itself",
        !X.immBuildCheck(X.immTokens(s.ru).slice(1).concat(s.spare.slice(0, 1)), X.immTokens(s.ru)).ok || !s.spare.length);
    });
    const trap = src.find(s => s.trap);
    check(tag + "trap sentence has spare tiles from its near-misses", !!trap && trap.spare.length >= 1 && !!trap.why);
  });
  check("build: most sentences come with a spare tile (" + spareN + " across " + srcN + ")", spareN >= srcN);
})();
(function blitz() {
  const wordsIds = [10, 20, 30, 40];
  const st = {}; wordsIds.forEach(id => st[id] = { streak: 0, at: 0 });
  let last = null, asked = 0, twice = false; const count = {};
  for (;;) {
    const id = X.immBlitzNext(st, wordsIds, last);
    if (id == null) break;
    if (id === last && wordsIds.some(x => x !== id && st[x].streak < X.IMM_STREAK)) twice = true;
    asked++; st[id].at = asked; st[id].streak++; count[id] = (count[id] || 0) + 1; last = id;
    if (asked > 100) break;
  }
  check("blitz: all right → each word exactly IMM_STREAK times", wordsIds.every(id => count[id] === X.IMM_STREAK) && asked === 4 * X.IMM_STREAK);
  check("blitz: never the same word twice running while another is open", !twice);
  // one word always missed: the others clear, it keeps coming, and the cap is what ends it
  wordsIds.forEach(id => st[id] = { streak: 0, at: 0 }); last = null; asked = 0;
  while (asked < X.IMM_BLITZ_CAP) {
    const id = X.immBlitzNext(st, wordsIds, last); if (id == null) break;
    asked++; st[id].at = asked; st[id].streak = id === 30 ? 0 : st[id].streak + 1; last = id;
  }
  check("blitz: a word that keeps missing keeps coming back", asked === X.IMM_BLITZ_CAP && st[30].streak === 0);
  check("blitz: the others cleared meanwhile", [10, 20, 40].every(id => st[id].streak >= X.IMM_STREAK));
  check("blitz: nothing left → null", X.immBlitzNext({ 1: { streak: 9 } }, [1], null) === null);
})();

/* ---- 8. Words without a written profile ---- */
(function lean() {
  const w = X.DECK.find(x => x.ru === "человек");
  check("lean: the example gets its gap", X.immBracket(w.ex, w) === "Этот [человек] мне знаком.");
  const v = X.DECK.find(x => x.id === 643);
  check("lean: an inflected verb is found", X.immCloze(X.immBracket(v.ex, v)).target === "зарабатывает");
  const id = X.DECK.find(x => !X.IMM_PROFILES[x.id] && x.ex).id;
  const p = X.immProfile(id);
  check("lean: profile built from the deck", p.lean === true && p.stress === X.DECK_BY_ID[id].ru && p.gloss === X.DECK_BY_ID[id].en && typeof p.group === "string");
  check("lean: written profiles are returned as written", X.immProfile(639) === X.IMM_PROFILES[639]);
  let found = 0, tried = 0;
  X.DECK.forEach(d => { if (d.ex) { tried++; if (X.immBracket(d.ex, d)) found++; } });
  check("lean: most deck examples yield a gap (" + found + "/" + tried + ")", found / tried > 0.7);
})();

/* ---- 9. The drill's schedule is never written ---- */
(function hands_off() {
  const a = src.indexOf("/* ---------------- 🔥 Immersion"), b = src.indexOf("/* ---------------- GitHub sync");
  const sec = src.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, "");
  check("hands off: section found", a > 0 && b > a);
  check("hands off: never calls resolve()", !/\bresolve\(/.test(sec));
  check("hands off: never calls logDay() or card()", !/\blogDay\(/.test(sec) && !/[^.\w]card\(/.test(sec));
  check("hands off: never assigns box / due / reps / lapses / introduced",
    !/\.(box|due|reps|lapses|introduced)\s*(=[^=]|\+\+|--|\+=|-=)/.test(sec));
})();

console.log(`Immersion invariants: ${pass}/${pass + fail} passing`);
if (fail) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("All green.");
