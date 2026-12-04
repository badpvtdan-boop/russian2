/* Stories (mixed English–Russian reading) invariants for russian-trainer.html.
 *
 * Covers: reading the writer's labelled reply; splitting mixed text into tappable Russian words
 * (stress marks kept for the eye, dropped for the lookup key); the Russian dial's one-step
 * rules; merging the dial across devices; the "say it in Russian" check (spoken or typed in
 * Latin letters); finding the words he is learning inside a story; and, statically, that the
 * section is wired in (tab, view, saved state, merge) and never writes to the drill's schedule.
 * Like the other suites, the real code is extracted from the shipped HTML and run in a Node vm.
 *
 * Run: node tests/stories-invariants.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "..", "russian-trainer.html"), "utf8");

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
  let start = src.indexOf("const " + name + "=");
  if (start < 0) start = src.indexOf("const " + name + " ");
  if (start < 0) throw new Error("const not found: " + name);
  return matchBlock(start, open, close, true) + ";";
}

const FNS = ["norm", "lev", "stripStress", "talkWords", "talkWordOk", "talkSpeakable", "talkStem", "talkTokenHas", "talkUsesWord",
  "latToCyr", "hasLatin",
  "stoClampMix", "stoNextMix", "stoMerge", "stoKey", "stoTokens", "stoRuKeys", "stoRuShare", "stoStripAsides", "stoParse", "stoSayOk", "stoUsesWord"];
const code = [
  extractConst("LAT_MULTI", "[", "]"),
  extractConst("LAT_ONE", "{", "}"),
  extractConst("STO_MIX", "[", "]"),
  extractConst("STO_THEMES", "[", "]"),
  ...FNS.map(extractFn),
  "this.X = {STO_MIX, STO_THEMES};",
].join("\n");
const sb = { console };
vm.createContext(sb);
vm.runInContext(code, sb);
const X = sb.X;

let pass = 0, fail = 0; const fails = [];
function check(name, cond) { if (cond) pass++; else { fail++; fails.push(name); } }

/* ---- the dial ---- */
const top = X.STO_MIX.length - 1;
check("dial: seven steps, Russian share only ever goes up", X.STO_MIX.length === 7 && X.STO_MIX.every((m, i) => i === 0 || m.pct > X.STO_MIX[i - 1].pct));
check("dial: the last step is all Russian", X.STO_MIX[top].pct === 100);
check("dial: every step tells the writer how", X.STO_MIX.every(m => m.label && m.how && m.how.length > 30));
check("dial: clamp keeps it in range", sb.stoClampMix(-3) === 0 && sb.stoClampMix(99) === top && sb.stoClampMix("2") === 2 && sb.stoClampMix("x") === 1);
check("dial: no help and all right → one step more", sb.stoNextMix(2, 0.05, 3, 3, 0) === 3);
check("dial: no help, no questions → one step more", sb.stoNextMix(2, 0, 0, 0, 0) === 3);
check("dial: one question missed → stays", sb.stoNextMix(2, 0.05, 2, 3, 0) === 2);
check("dial: some taps → stays", sb.stoNextMix(2, 0.2, 3, 3, 0) === 2);
check("dial: lots of taps → one step less", sb.stoNextMix(2, 0.4, 3, 3, 0) === 1);
check("dial: most questions wrong → one step less", sb.stoNextMix(2, 0, 1, 3, 0) === 1);
check("dial: English opened on most paragraphs → one step less", sb.stoNextMix(2, 0, 3, 3, 0.67) === 1);
check("dial: any English opened → no step up", sb.stoNextMix(2, 0, 3, 3, 0.34) === 2);
check("dial: never above the top", sb.stoNextMix(top, 0, 3, 3, 0) === top);
check("dial: never below the bottom", sb.stoNextMix(0, 0.9, 0, 3, 1) === 0);
check("dial: moves one step at a time", [0,1,2,3,4,5,6].every(m => [[0,3,3,0],[0.9,0,3,1],[0.2,2,3,0]].every(a => Math.abs(sb.stoNextMix(m, ...a) - m) <= 1)));

/* ---- merge ---- */
{
  const a = { mix: 4, n: 3, last: "2026-12-04T10:00:00.000Z" }, b = { mix: 2, n: 5, last: "2026-12-03T10:00:00.000Z" };
  const m = sb.stoMerge(a, b);
  check("merge: the more recent device's dial wins", m.mix === 4 && sb.stoMerge(b, a).mix === 4);
  check("merge: count is the larger", m.n === 5);
  check("merge: last is the later", m.last === a.last);
  check("merge: symmetric", JSON.stringify(sb.stoMerge(b, a)) === JSON.stringify(m));
  check("merge: missing on one side keeps the other", JSON.stringify(sb.stoMerge(a, undefined)) === JSON.stringify(a) && JSON.stringify(sb.stoMerge(undefined, a)) === JSON.stringify(a));
  check("merge: both missing → the default", JSON.stringify(sb.stoMerge(undefined, undefined)) === JSON.stringify({ mix: 1, n: 0, last: null }));
  check("merge: a junk dial falls back", sb.stoMerge({ mix: "x", last: "z" }, undefined).mix === 1);
}

/* ---- tokens ---- */
{
  const t = sb.stoTokens("I was sitting в па́рке, eating мой бутерброд — Ёжик и кто-то!");
  const ru = t.filter(x => x.ru).map(x => x.t);
  check("tokens: finds every Russian word", JSON.stringify(ru) === JSON.stringify(["в", "па́рке", "мой", "бутерброд", "Ёжик", "и", "кто-то"]));
  check("tokens: stress kept on screen", ru.includes("па́рке"));
  check("tokens: lookup key drops stress, case and ё", t.find(x => x.t === "па́рке").k === "парке" && t.find(x => x.t === "Ёжик").k === "ежик");
  check("tokens: hyphenated word stays whole", t.some(x => x.t === "кто-то" && x.k === "кто-то"));
  check("tokens: glued back together gives the text", t.map(x => x.t).join("") === "I was sitting в па́рке, eating мой бутерброд — Ёжик и кто-то!");
  check("tokens: English only → no Russian", sb.stoTokens("Just English.").every(x => !x.ru));
  check("share: counts Russian against all words", Math.abs(sb.stoRuShare({ paras: ["I see кошку and собаку"] }) - 0.4) < 1e-9);
}

/* ---- the reply ---- */
const reply = `Here you go.
TITLE: Мой бутерброд and the squirrel
TITLE_EN: My sandwich and the squirrel
P: I was sitting в па́рке, eating мой бутербро́д.
TR: I was sitting in the park, eating my sandwich.
**P:** Then вдруг a squirrel took it.
TR: Then suddenly a squirrel took it.
GLOSS: па́рке = park (в па́рке, in the park — prepositional)
GLOSS: в = in
GLOSS: мой = my
GLOSS: бутербро́д = sandwich
GLOSS: вдруг = suddenly
GLOSS: мой = should not overwrite
GLOSS: broken line without equals
Q: What did the squirrel take? | the sandwich | the dog | a book | the bench
Q: Where was he? | in the park | at home | at work | on a train
Q: too | short
SAY: in the park | в па́рке
SAY: no russian here | in the park
SAY: suddenly | вдруг
END`;
{
  const st = sb.stoParse(reply);
  check("parse: title and English title", st.title === "Мой бутерброд and the squirrel" && st.titleEn === "My sandwich and the squirrel");
  check("parse: paragraphs, bold labels too", st.paras.length === 2 && /^Then вдруг/.test(st.paras[1]));
  check("parse: one translation per paragraph", st.trans.length === 2 && st.trans[1].startsWith("Then suddenly"));
  check("parse: gloss keyed without stress", st.gloss["парке"] && st.gloss["бутерброд"] === "sandwich");
  check("parse: first gloss wins", st.gloss["мой"] === "my");
  check("parse: a gloss line without = is skipped", Object.keys(st.gloss).length === 5);
  check("parse: questions, right answer first, short ones dropped", st.qs.length === 2 && st.qs[0].opts[0] === "the sandwich" && st.qs[0].opts.length === 4 && st.qs[0].a === 0);
  check("parse: say lines need Russian", st.says.length === 2 && st.says[0].ru === "в па́рке");
  check("parse: END seen", st.ended === true);
  check("parse: chatter outside the labels ignored", !st.paras.some(p => /Here you go/.test(p)));
  check("parse: Russian keys of the story", JSON.stringify([...sb.stoRuKeys(st)].sort()) === JSON.stringify(["бутерброд", "в", "вдруг", "мой", "парке"].sort()));
  const lateTr = sb.stoParse("P: one\nP: two\nTR: two in English");
  check("parse: a missing translation leaves a gap, not a shift", lateTr.trans.length === 2 && lateTr.trans[0] === "" && lateTr.trans[1] === "two in English");
  check("parse: empty reply → nothing", sb.stoParse("").paras.length === 0);
}

/* ---- no giving the Russian away ---- */
{
  const f = sb.stoStripAsides;
  check("asides: translit + 'in Russian' goes", f("We are going to get мороженое (morozhenoe - ice cream in Russian).") === "We are going to get мороженое.");
  check("asides: English meaning after a Russian word goes", f("I ate мой бутерброд (my sandwich) quickly.") === "I ate мой бутерброд quickly.");
  check("asides: mixed brackets go", f("She bought хлеб (хлеб = bread) today.") === "She bought хлеб today.");
  check("asides: stress-marked word counts as Russian", f("He saw a бе́лка (squirrel)!") === "He saw a бе́лка!");
  check("asides: an English aside after English stays", f("We met Anna (my cousin) в па́рке.") === "We met Anna (my cousin) в па́рке.");
  check("asides: a Russian aside stays", f("Он сказа́л (ти́хо), что всё хорошо́.") === "Он сказа́л (ти́хо), что всё хорошо́.");
  check("asides: text without brackets is untouched", f("I was sitting в па́рке.") === "I was sitting в па́рке.");
  const st = sb.stoParse("TITLE: Моро́женое (ice cream)\nP: We want моро́женое (ice cream in Russian) now.");
  check("asides: stripped from the story and the title as it is read", st.paras[0] === "We want моро́женое now." && st.title === "Моро́женое");
}
check("asides: the writer is told never to explain the Russian", /NEVER explain or translate the Russian inside the story/.test(extractFn("stoSystem")));

/* ---- say it in Russian ---- */
check("say: exact", sb.stoSayOk("в па́рке", "в парке"));
check("say: capitals and punctuation don't matter", sb.stoSayOk("в па́рке", "В парке."));
check("say: typed in Latin letters", sb.stoSayOk("мой бутербро́д", "moy buterbrod"));
check("say: one slip of the ear on a long word", sb.stoSayOk("мой бутербро́д", "мой бутирброд"));
check("say: wrong words fail", !sb.stoSayOk("в па́рке", "на работе"));
check("say: nothing fails", !sb.stoSayOk("в па́рке", ""));
check("say: padded with much else fails", !sb.stoSayOk("в па́рке", "я был в парке вчера с моей собакой"));
check("say: three of four words passes", sb.stoSayOk("я ем мой бутербро́д", "я ем бутерброд"));
check("say: half the words fails", !sb.stoSayOk("я ем мой бутербро́д", "я ем"));

/* ---- his words inside the story ---- */
{
  const st = { title: "", paras: ["He took мою ло́жку and ушёл."] };
  check("words: an inflected form counts", sb.stoUsesWord(st, { ru: "ло́жка", en: "spoon", pos: "noun" }));
  check("words: a word not there doesn't", !sb.stoUsesWord(st, { ru: "ви́лка", en: "fork", pos: "noun" }));
  check("words: English text never counts", !sb.stoUsesWord({ title: "", paras: ["spoon spoon"] }, { ru: "ло́жка", en: "spoon", pos: "noun" }));
}

/* ---- themes ---- */
check("themes: surprise first, then real scenes with a hint each", X.STO_THEMES[0].id === "surprise" && X.STO_THEMES.length >= 6 && X.STO_THEMES.every(t => t.id && t.icon && t.label && t.hint));

/* ---- wiring, statically ---- */
check("wired: a Stories tab", /id="tab-stories"/.test(src) && /\$\("tab-stories"\)\.onclick=\(\)=>showView\("stories"\)/.test(src));
check("wired: a Stories view", /<div id="view-stories" class="hide">\s*<div id="sto-root"><\/div>/.test(src));
check("wired: showView knows stories", /\["home","drill","lessons","talk","stories","exam","immerse"\]/.test(extractFn("showView")) && /renderStories\(\)/.test(extractFn("showView")));
check("wired: leaving the tab stops the microphone", /stoStopRec\(\)/.test(extractFn("showView")));
check("sync: blank() carries stories", /stories:\{mix:1,n:0,last:null\}/.test(extractFn("blank")));
check("sync: mergeStates() merges stories", /m\.stories\s*=\s*stoMerge\(a\.stories,\s*b\.stories\)/.test(extractFn("mergeStates")));
check("talk: replies still default to 1500 tokens", /max_tokens:maxTokens\|\|1500/.test(extractFn("talkBody")));
check("stories: asks for room to write the whole story", /,\s*\{\},\s*6000\)/.test(extractFn("stoWrite")));
check("stories: finishing the reading counts the day", /creditStudyDay\(\)/.test(extractFn("stoCredit")) && /stoCredit\(\)/.test(extractFn("stoAfterReading")));

/* The drill's schedule is never touched from here. */
const stoFns = [...src.matchAll(/function (sto[A-Za-z]*)\(/g)].map(m => m[1]);
const bodies = [...new Set(stoFns)].map(extractFn).join("\n");
check("schedule: found the section's functions", stoFns.length >= 30);
check("schedule: nothing calls resolve()", !/\bresolve\(/.test(bodies));
check("schedule: nothing writes box/due/reps/lapses", !/\.(box|due|reps|lapses|introduced)\s*=[^=]/.test(bodies));
check("backup: story texts stay on the device", /localStorage\.setItem\(STOKEY/.test(extractFn("stoShelfSave")) && !/S\.stories\.(shelf|saved|list)/.test(bodies));

console.log(`\nStories invariants: ${pass}/${pass + fail} passing`);
if (fail) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
console.log("All green.");
