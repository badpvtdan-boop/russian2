# Russian Trainer

A personal, single-file Russian tutor. Guided daily vocabulary drilling with spaced
repetition, structured grammar lessons, audio, and a curriculum that always tells you
what to do next. Built to run for free with no backend — the app is plain offline HTML; progress backs up
to this repo. The one exception is the optional **🗣 Talk** tab, which calls Anthropic's API
with the user's own key (see below).

## Run it

Open `russian-trainer.html` in any modern browser (double-click it). No install, no server.
Everything runs locally; progress is saved in the browser and synced to GitHub.

**Day to day it runs from a home-screen icon on the phone, off a hosted copy served from
this repo — not from a local clone.** Two things follow, and both have already bitten:

- **A source edit does not reach the phone until it is pushed.** Editing the working copy
  fixes nothing on the device that's actually being used. Push, then reload on the phone,
  then confirm the **App version** line in Settings matches what you just shipped.
- **That device's storage is the only copy of the live state**, and iOS can reclaim it
  without asking. The backup in this repo is the safety net — see cold-start restore in
  `BACKLOG.md`.

## What's inside

- **Home** — a "Next up" recommender and a guided path (vocab milestones + grammar units).
- **Drill** — spaced repetition over a 160-word deck (50 nouns w/ gender, 50 verbs w/ aspect,
  60 adjectives). 5 new + 40 review per day (see the load invariant below); reviews are served
  most-overdue-first, due dates are load-balanced so cohorts don't all return on the same day,
  and misses come back until answered. "I know this" on a review word counts as finishing that review (it used to count for nothing, so the home card's "Review N" never cleared); on a brand-new word it doesn't, so a genuinely new word takes its place. The home card's review number and the drill's review queue both come from `todaysReviewIds()`, so they always agree. "Extra practice" serves overdue reviews before new
  words, and won't introduce new words into an already-overloaded tomorrow. The card shows only
  the part of speech before the answer — gender, aspect and the partner verb were giving it away —
  and spells them out on the feedback panel afterwards. Wrong options never include the word's
  aspect partner or a word sharing one of its meanings (`choiceClash`). Audio via browser TTS.
  **Answer mode "Mixed" (the default since 2026-10-26) is an exercise ladder:** the format is
  chosen per word from its box (`exerciseFor()`), so each word gets harder until it can be
  produced cold — new words are met and then matched (one spare look-alike, so the last pair
  is never free), and after that every word alternates "hear it, pick the meaning" with
  look-alike multiple choice (`smartDistractors()`). Letter tiles (box 3+) and typing (box 5+)
  were the top two rungs until 2026-10-27, when Danny had both taken out; typing remains only
  as "Type it only" — Latin letters accepted (`gradeTyped()`, live Cyrillic preview). Every format scores through the same
  `resolve()`, so the scheduler is unchanged. The listening card has a **Show word** fallback (and shows the word itself if the sound fails; on phones, Play again reminds you about the silent switch): a shown card scores normally but sets `listenOwed`, so the word comes back as a listening card until it is heard and answered. "Multiple choice only" and "Type it only" remain.
- **Lessons** — explain → practice → scored test (75% to pass). Units: Prepositional case,
  Accusative case, Verb aspect, Verbs of motion. A lesson carrying too much for one screen can
  instead declare `steps`: a sequence of one-idea chunks, each immediately practising the point
  it just taught, followed by a `recap` and then the same graded test. Lessons without `steps`
  keep the original single-screen flow untouched.
  A lesson can also carry **`sentences`** (3–7 everyday sentences, each with `ru`, `en`, `why` and
  near-miss `wrong` versions) and **`faq`** (the follow-up questions people always ask). The
  sentences are shown with audio before the recap, listed on the **📝 My sentences** page once the
  lesson is passed, and folded into grammar review as "say it in Russian" items (review ids
  `lesson#s0…`). Lessons with sentences must explain every test answer (`why`, shown only after the
  pick is scored) and make at least half the test whole-sentence choices, so the test checks the
  decision rather than spotting the one option with the right-looking ending. Any passed lesson
  has **↻ Refresh**: its summary, sentences and a quick unscored quiz from its review pool.
  **Drilled parts (2026-12-14).** A step may carry `drill` instead of `practice`: it then runs as a Part — spot (pick the sentence) → choose (fill the gap) → build (word tiles plus a wrong-form spare) → say (mic or typed, never blocks) → a 4-question check, 3 to pass, a retry drawn fresh from a pool of 6+. Misses in spot/choose/build come back before the stage ends. Finished parts are saved in `S.lessons[id].parts` (merged as a max), so a lesson can be done a part a day; after the last part a mixed review (2 per part) runs before sentences → recap → the unchanged test. First used by "Instrumental: Jobs, Places & With Me". Checks: `tests/drill-invariants.mjs`; `lesson-invariants` checks every drill item and that none repeats a test question.
  The Instrumental is the first lesson in this shape (2026-10-06), modelled on a Gemini lesson that
  worked: majority rules only, one idea at a time, five sentences to keep. "Prefixes That Change
  Meaning" followed on 2026-10-22, split into three: the core lesson (the everyday direction
  prefixes), "Prefixes: One Root, Many Verbs" (the писа́ть family and -ыва- habit partners) and
  "Prefixes: How Much of It" (по-/за-/до- and the empty-or-not catch).
  Numbers followed on 2026-10-23, split in two and moved after the Genitive it leans on:
  "Numbers: One, Two, Five" (the three groups, with five-and-up taught as the handful of words
  you actually count — years, roubles, hours, minutes, days) and "Numbers: Big Numbers & “How
  Many”" (the last-digit rule, 11–14, ско́лько, мно́го/ма́ло/не́сколько).

- **🗣 Talk** (2026-11-20) — spoken conversation practice, Praktika-style. The phone speaks
  Russian (browser speech, the drill's voice), listens to the answer (browser speech
  recognition, `ru-RU`; typing with Latin letters is the fallback), and Claude plays the
  partner over the Anthropic Messages API, called **straight from the browser with the user's
  own key**. The key lives in its own localStorage entry (`rt_talk_v1`), exactly like the
  GitHub token — never in the saved state or `progress.json`. Topics: one conversation per
  grammar lesson (generated from the lesson's title, steps and sentences; the Instrumental has
  hand-written guidance and is featured), seven everyday situations, and free talk. Every
  reply is a fixed set of labelled lines (`SAY/EN/FIX/EASY/WORDS/START/ANSWER/ANSWER_EN/END`,
  parsed by `talkParse()`), **streamed**: the `SAY` line is spoken sentence by sentence while
  the rest still arrives (`talkSplitSentences()`), which is what keeps the gap between turns
  short. The other lines are the help (easier either/or question, word bank, first words, a
  full answer, or say it in English) and one correction per turn, which can be replayed and
  repeated back to the mic. Help per topic is Lots / Some / Little and **fades by rule**
  (`talkNextHelp()`): help on ≤¼ of answers → one step less next time, on more than half → one
  step more. Corrections and looked-up answers become **sentences to keep** per topic. Saved as
  `S.talk[topicId] = {n,last,help,keep}`, merged by `talkMergeTopic()`.
  **Current vocabulary** (2026-11-20.10): the 80-word list the partner gets is his *strongest*
  words (background). The words he is learning right now — introduced in the drill, box below
  `KNOWN_BOX`, most recently drilled first — go in separately: `talkCurrentWords()` picks
  `TALK_CURRENT_N` (10) when a conversation starts, `talkCurrentBlock()` tells the partner to
  build questions whose natural answer uses them, and every answer's turn tag lists the ones he
  hasn't said yet. On screen they sit in a strip above the conversation (👂 heard, ✓ said),
  matched by a rough stem (`talkUsesWord()`) so inflected forms count; an answer given in English
  never counts as saying one. The end screen lists said / heard / didn't come up. Per
  conversation only — nothing new in the saved state, and the drill's scheduling is untouched.
  The Talk page also has a **🧩 Your current words** conversation (`TALK_VOCAB`, 2026-11-20.11) — no grammar point, every question built round one learning word — with the words listed on its card.

- **🔥 Immersion** (2026-12-03) — a 15–20 minute session on the words the drill keeps losing.
  Some words never stick: заявле́ние had been shown 63 times and lost 33, because the drill card
  only ever gives one way in. The list is `immCandidates()`: introduced words with at least
  `IMM_MIN_LAPSES` lapses, most lapses first, top `IMM_N` (10), shown as a card on Home. A session
  is **nothing but exercises** — no reading first. Group by group (3–4 related words,
  `immChunks()`): a matching grid (one spare Russian word), a gap-fill per word, then a
  **build-the-sentence** per word: English on top, tap whole-word tiles into order
  (`immTokens()`), with one or two spare tiles that are other forms of the word, or the words the
  trap sentence's near-misses use (`immBuildSources()`). Russian word order is loose, so the
  right words in another order count, and the feedback shows the usual order (`immBuildCheck()`).
  It ends with a **final round** (`immBlitzNext()`): gap-fills and builds alternate, a mixed
  matching grid every `IMM_MATCH_EVERY` (8) questions, and it only finishes when every word has
  been right `IMM_STREAK` (3) times running (a matching mix-up resets the run too), or at
  `IMM_BLITZ_CAP` questions. Wrong options come from the same group first, because those are
  the words that get mixed up. **A miss is where the teaching happens**: the feedback says what
  the word you picked actually means, gives the one tip for that mistake (the "don't mix up"
  line, the grammar rule, or the trap's explanation), and folds the full write-up (built from,
  forms, grammar, phrases) under "More about …". The first version (2026-12-03.1) opened every
  word with that write-up as a reading screen; Danny found it got in the way, so 2026-12-03.2
  made it miss-only. Content lives in `IMM_PROFILES`, written by hand for the current ten. A word
  that climbs onto the list without one gets a plain profile from its deck entry: gap-fill only,
  since its example sentence has no English to build from.
  **The drill's schedule is never touched**: nothing in the section calls `resolve()` or writes
  box/due/reps/lapses, and the test suite checks that. A finished session saves per word the
  card's lapses and reps at that moment (`S.immersion[id]`, merged by `immMergeWord()`), and the
  word **graduates** off the list only after `IMM_GRAD_REVIEWS` (3) drill reviews since then with
  no new lapse. Cramming feels like knowing; the drill afterwards is the honest test.
  The first answer of a session counts toward the streak (`creditStudyDay()`), like Talk.

- **📖 Stories** (2026-12-04) — mixed English–Russian reading, "Runglish" style: Claude (Talk's key
  and model, through `talkStream()`, asked for up to 6000 tokens) writes a short real-life story
  round his own words. The words he is learning now (`talkCurrentWords()`, 8) must appear in
  Russian; his strongest words lean Russian; anything he hasn't met stays English; Russian
  chunks keep to grammar from lessons he has passed. How much is Russian is a seven-step dial
  (`STO_MIX`, "Mostly English" → "All Russian") that moves one step per new story by rule
  (`stoNextMix()`): taps on ≤10% of the story's Russian words, no English opened and every
  question right → one step more; taps on >30%, English opened on more than half the
  paragraphs, or under half the questions right → one step less. The reply is labelled lines
  (`TITLE/TITLE_EN/P/TR/GLOSS/Q/SAY/END`, parsed by `stoParse()`). Every Russian word is
  tappable (`stoTokens()` — stress kept on screen, dropped for the lookup): it is spoken, and its
  meaning comes from the story's own gloss, else the deck. After reading: three questions on
  what happened, then two "say it in Russian" lines from the Russian he just read — spoken, or
  typed with Latin letters (`stoSayOk()`). Finishing the reading counts the day for the streak.
  **Saved state is just the dial**: `S.stories = {mix, n, last}`, merged by `stoMerge()`. The
  stories themselves stay on the device (`rt_stories_v1`, last 15) for rereading, so the backup
  doesn't grow; rereading never moves the dial. The drill's schedule is never touched — the
  test suite checks that statically.

## Data & sync

- **`progress.json`** holds all learning state (words, scheduling, streak, lesson scores).
- The app writes it **directly to this repo from the browser** via the GitHub API
  (Settings → GitHub sync). Learning state lives in the browser's localStorage and is
  pushed as `progress.json`.
- **A day must never live on one device.** Pushing used to happen only when a session
  reached a finish screen, so closing the app on card 39 of 40 left that day's only copy
  in one browser's storage. Now every local write marks the state dirty and a push
  follows: forced on the first credit of a new day, debounced ~15s after any later
  change, and flushed on `visibilitychange`/`pagehide` — the last moment a phone can
  send anything. `ghSave()` calls `save(true)` so it never re-arms the scheduler it is
  already servicing.
- **The home screen states the backup's health** and says so in orange when it is bad:
  never pushed from this device, sync not configured here, pushes failing (with the real
  error), or local changes not yet sent. A device that silently never backs up was how
  2026-09-14 was lost: a second copy of the app has its own localStorage, and the token
  lives in that same storage, so an unconfigured copy pushed nothing and said nothing.
- **Do not hand-edit or commit `progress.json` from a local clone.** The browser owns it.

## Working on the source (important)

Because the browser keeps pushing `progress.json`, a local clone goes stale as soon as you
use the app. So:

1. **`git pull` before you commit** source edits.
2. **Never force-push.** If a push is rejected as out-of-date, pull — don't force. A force-push
   would overwrite the browser's `progress.json` and destroy saved progress.
3. Stage source files **by name** (e.g. `git add russian-trainer.html`); avoid `git add .` so
   you never accidentally clobber `progress.json`.
4. **Any new field added to the saved state (`blank()`) MUST be added to `mergeStates()` in the
   same change** — merge is the only safety layer now; a field it doesn't handle is silently
   reset on every sync. Device-local facts (when this browser last pushed) deliberately live
   in their own localStorage key, NOT in the saved state, so they never travel through merge.
5. **Never write through `localStorage.setItem(KEY, …)` directly; go through `save()`.** It runs
   `saveGuard()`, which refuses a blank state on top of a populated one — the exact shape of the
   wipe — and it reports write failures instead of swallowing them. Likewise `load()` never lets
   an unreadable save be silently replaced: the bytes are copied aside under `rt_state_corrupt_*`
   and `LOCAL_FAULT` is set so the UI can say the device is not actually brand-new.
6. **`REVIEW_PER_DAY` and `NEW_PER_DAY` are not independent.** With the `INTERVALS` ladder,
   every new word costs `INTERVALS.length - 2` reviews on its way to the top box, so N new
   words a day generates that many times N reviews a day *forever*. The original 10/20 pair
   was a 3x deficit — it could only ever sustain ~3.3 new words a day, and the difference
   piled up as a backlog no daily cap could clear. If you raise `NEW_PER_DAY`, raise
   `REVIEW_PER_DAY` with it; `tests/backlog-invariants.mjs` fails if you don't.

## Tests

    node tests/streak-invariants.mjs
    node tests/backlog-invariants.mjs
    node tests/lesson-invariants.mjs
    node tests/sync-invariants.mjs
    node tests/ladder-invariants.mjs
    node tests/talk-invariants.mjs
    node tests/immersion-invariants.mjs
    node tests/stories-invariants.mjs
    node tests/popquiz-invariants.mjs
    node tests/drill-invariants.mjs

All eight read the real code out of `russian-trainer.html` and run it in a Node vm, so they
exercise what ships rather than a copy that can drift. Run the first two after touching the
SRS engine, the daily caps, or `mergeStates`; the third after touching lesson content or the
lesson runner; the fourth after touching `save`/`load`, `saveGuard`, the sync scheduler, or
anything that decides when progress leaves the device; the fifth after touching the drill's
exercise formats, Latin-typing grading, or look-alike wrong answers; the sixth after touching
the Talk tab's reply format, speech streaming, fading help or its saved record; the last after touching
Stories.

## Authoring lesson & story content

Reading-story content must follow the **story authoring principles in `BACKLOG.md`** (search
"Story authoring principles"): natural, real-life Russian in a coherent scene; unambiguous
English glosses (no double-meaning words like "bright"); and grammatical gender surfaced rather
than smoothed over — он/она/оно pointing at an *object* is translated "it," with the gloss saying
*why*. Read those before writing any story.

## Files

- `russian-trainer.html` — the entire app (self-contained: HTML, CSS, JS, deck, lessons, Talk, Stories).
- `progress.json` — user progress, written by the app (do not edit by hand).
- `BACKLOG.md` — roadmap: remaining cases, grammar topics, and features.
- `russian-trainer-spec.md` — original design spec.

## Roadmap

See `BACKLOG.md`. Next up: the Genitive case.
