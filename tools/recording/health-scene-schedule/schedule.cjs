#!/usr/bin/env node
// schedule.cjs: the health second helix, block by block, from approved pieces.
// Plain and deterministic: no model, no database, no audio, no clock. Same input -> same bytes.
//   node schedule.cjs [scene1-approved.json] [scene1-pod-lines.json] [scene2-pod-lines.json] > schedule.md
//   node schedule.cjs --all [--detail] > all.md   (every scene, approved else proposed; per-scene table; --detail adds every block)
//   node schedule.cjs --track nurse|doctor [--detail] > nurse.md   (one speaking-mode option: scenes 1-12 or 13-23, from block 1)
// The rule is the plan v2.1 (/d/99d9c2f2) sections 3.3, 3.4 and 3.8, as Aran approved it 2026-12-01.
"use strict";
const fs = require("fs");
const path = require("path");
const { standaloneCy } = require("./mutation-guard.cjs");
const here = (f) => path.join(__dirname, f);

// --- settled by the plan (decisions Aran accepted) ---
const REVISITS_PER_BUILD = 3;        // 3.4: each built sentence is revisited in the 3 blocks after its build
const PAIR_DELAY = REVISITS_PER_BUILD + 1; // decision 4: a line's pair arrives the block after its LAST build's 3rd revisit
const FINAL_STAGE = 8;               // decision 5: stage 8 (A 2x, B 2x) is final; live stage 9 unused; a pair drops out after its stage-8 block (Aran, 3 Dec)
const BLOCKS_PER_STAGE = 1;          // decision 22: one stage per block
const REMINDER = "You can practise earlier scenes in the listening mode"; // 3.8, after the outro in the drop-out block
// --- choices the plan leaves unstated (listed at the top of the page so Aran can overrule) ---
// Aran, 2026-12-02 (Y to "drop the repeat intros and turn the five repeat sentences into revisits"):
const REPLAY_INTRO_FOR_REPEATED_PIECE = false; // an already-taught piece is never re-introduced: a later build goes straight into it
const PLAY_DUPLICATE_BUILDS = false; // a word-for-word repeat build (duplicateOf: s08a, s14a, s14c, s24a, s30a) is not built again;
                                     // it becomes one revisit of its first build, in the block where it would have been built
// (the "English for B" in a pair is the pod line's own English, known_text: no constant, there is no other source)
const NEXT_SCENE_SPLIT = /(?<=[.?!])\s+/; // scene 2 has no pieces yet: placeholder builds split mechanically at . ? ! like the plan's 3.9
const BLOCKS_AFTER_DROPOUT = 3;      // how far past scene 1's drop-out the page runs (the plan's table ran 3 past)

const STAGES = { // 3.4 health pair table: what plays at each stage
  1: ["A", "B", "English for B", "B", "B"],
  2: ["A", "B", "English for B", "B", "B"],
  3: ["A", "B", "English for B", "B", "B 2x"],
  4: ["A", "B", "English for B", "B 2x", "B 2x"],
  5: ["A", "B", "B 2x", "B 2x"],
  6: ["A", "B", "B 2x"],
  7: ["A", "B 2x", "B 2x"],
  8: ["A 2x", "B 2x"],
};

const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
const line = (en, cy) => `${cap(en)} → ${cap(cy)}`;

/** 3.3 for one build: an array of {kind, text}. */
function buildLines(b, seen = new Set()) {
  const p = b.pieces, n = p.length, out = [];
  const chain = (k) => ({ en: k === n ? b.en : b.chains[k - 2], cy: p.slice(0, k).map((x) => x.cy).join(" ") });
  const C = (k) => (k === n ? { en: b.en, cy: b.cy } : chain(k));
  for (let k = 1; k <= n; k++) {
    const pk = p[k - 1];
    const key = (pk.introCy || pk.cy) + "|" + pk.en;
    if (REPLAY_INTRO_FOR_REPEATED_PIECE || !seen.has(key)) out.push({ kind: "intro", text: pk.intro });
    seen.add(key);
    // a piece said on its own is said unmutated (Aran, cs #973: a mutation only with its trigger present): 'gofyn', not 'ofyn'
    const alone = (x) => (n === 1 ? x.cy : standaloneCy(x));
    out.push({ kind: "line", text: line(pk.en, alone(pk)) }, { kind: "line", text: line(pk.en, alone(pk)) });
    for (let j = k - 1; j >= 1; j--) out.push({ kind: "line", text: line(p[j - 1].en, alone(p[j - 1])) });
    for (let j = 2; j <= k; j++) { const c = C(j); out.push({ kind: "line", text: line(c.en, c.cy) }); }
    if (k >= 2 && k < n) { const c = C(k); out.push({ kind: "line", text: line(c.en, c.cy) }); }
  }
  return out;
}

/** Professional lines of a scene, each with its sentence builds, and its pair partner (the next line). */
function sceneLines(lines, sentences, sceneNo) {
  const pros = [];
  lines.forEach((l, i) => {
    if (!/^(Nurse|Nyrs|Doctor)/.test(l.speaker)) return; // professionals: Nurse Siân, Doctor (the pod's speaker names)
    const B = lines[i + 1];
    if (!B || /^(Nurse|Nyrs|Doctor)/.test(B.speaker)) throw new Error(`${l.id}: no patient reply follows`);
    pros.push({ id: l.id.split(":").pop(), A: l, B, builds: sentences(l, pros.length) });
  });
  return pros.map((x, i) => ({ ...x, pair: (sceneNo === 1 ? "P" : sceneNo === 2 ? "Q" : `P${sceneNo}.`) + (i + 1), scene: sceneNo }));
}

function generate(approved, s1lines, s2lines, approved2) {
  const short = (id) => id.split(":").pop();
  // scene 1: builds from the approved pieces, grouped by pod line
  const byLine = new Map();
  for (const s of approved.sentences) for (const b of s.builds) {
    const k = s.line; if (!byLine.has(k)) byLine.set(k, []);
    byLine.get(k).push({ ...b, label: b.id, ...(b.duplicateOf && !PLAY_DUPLICATE_BUILDS ? { revisitOf: b.duplicateOf } : {}) });
  }
  const scene1 = sceneLines(s1lines, (l) => {
    const bs = byLine.get(short(l.id)); if (!bs) throw new Error(`no approved builds for ${l.id}`); return bs;
  }, 1);
  let n2 = 0;
  // scene 2 with approved pieces (scene2-approved.json): all builds of the pod line, a word-for-word repeat (duplicateOf) is a revisit
  const scene2 = approved2 ? sceneLines(s2lines, (l) => { const bs = approved2.sentences.filter((s) => s.line === l.id.split(":").pop()).flatMap((s) => s.builds.map((b) => ({ ...b, label: b.id, ...(b.duplicateOf ? { revisitOf: b.duplicateOf } : {}) })));
    if (!bs.length) throw new Error(`no approved builds for ${l.id}`); return bs; }, 2)
  : sceneLines(s2lines, (l) => l.target_text.split(NEXT_SCENE_SPLIT).map((cy) => ({ placeholder: true, label: `scene 2, sentence ${++n2}`, cy })), 2);
  const order = [...scene1, ...scene2].flatMap((L) => L.builds.map((b) => ({ b, L })));
  const firstBuild = new Map(order.map((o) => [o.b.label, o.b]));
  const lastReal = (L) => { const r = L.builds.filter((b) => !b.revisitOf); if (!r.length) throw new Error(`${L.id}: every build is a repeat`); return r[r.length - 1]; };
  let oi = 0; // position in order

  const built = []; // {b, block, revisits}
  const pairs = []; // live pairs {L, arrive}
  const blocks = [];
  let dropBlock = null, dropBlock2 = null;
  for (let blk = 1; ; blk++) {
    const block = { n: blk, build: null, revisits: [], repeats: [], listening: [], reminder: false, drops: [] };
    // a repeat build reached here is not built: it becomes a revisit of its first build in this block
    while (order[oi] && order[oi].b.revisitOf) { const o = order[oi++]; block.repeats.push({ ...firstBuild.get(o.b.revisitOf), label: o.b.revisitOf, insteadOf: o.b.label }); }
    // 1. the build
    const next = order[oi]; if (next) oi++;
    if (next) { block.build = next; }
    // 2. revisits: every earlier build with fewer than 3 revisits, oldest first
    for (const r of built) if (r.revisits < REVISITS_PER_BUILD) { r.revisits++; block.revisits.push(r.b); }
    if (next) built.push({ b: next.b, L: next.L, block: blk, revisits: 0 });
    // pairs arriving: a line whose last build was PAIR_DELAY blocks ago
    for (const L of [...scene1, ...scene2]) {
      const last = lastReal(L);
      const rec = built.find((r) => r.b === last);
      if (rec && rec.block + PAIR_DELAY === blk) pairs.push({ L, arrive: blk });
    }
    // 3. listening: live pairs, older scene first, dialogue order (pairs list is already in that order)
    // PAIR DROP-OUT (Aran, 3 Dec 2026, review /d/370fab58, thread ww-0cd7dd69 msg 972: "a listening pair drops
    // out of the health block once it reaches stage 8"): a pair plays its stage-8 block once and leaves; it no
    // longer waits on stage 8 for its scene. Same rule as the learner app's healthBlock.ts (#374·AO).
    // Uncapped: past FINAL_STAGE the pair has played its stage-8 block and has dropped out.
    const stageOf = (p) => 1 + Math.floor((blk - p.arrive) / BLOCKS_PER_STAGE);
    for (const p of pairs) if (stageOf(p) <= FINAL_STAGE) block.listening.push({ L: p.L, stage: stageOf(p) });
    // a scene drops out (with the reminder) in the block its LAST pair plays stage 8: every pair has arrived
    // and none is below stage 8 (the rest have already dropped out)
    for (const sc of [scene1, scene2]) {
      if (sc[0].scene === 1 ? dropBlock : dropBlock2) continue;
      const arrived = pairs.filter((p) => p.L.scene === sc[0].scene);
      if (arrived.length === sc.length && arrived.every((p) => stageOf(p) >= FINAL_STAGE)) {
        block.drops.push(sc[0].scene); block.reminder = true;
        if (sc[0].scene === 1) dropBlock = blk; else dropBlock2 = blk;
      }
    }
    blocks.push(block);
    if (approved2 ? (dropBlock2 && blk >= dropBlock2 + BLOCKS_AFTER_DROPOUT) : (dropBlock && blk >= dropBlock + BLOCKS_AFTER_DROPOUT)) break;
    if (blk > 1000) throw new Error("runaway");
  }
  return { scene1, scene2, blocks, dropBlock, dropBlock2 };
}

function render(approved, g, approved2) {
  const o = [];
  const lastS1 = g.blocks.filter((b) => b.build && b.build.L.scene === 1).pop().n;
  const seen = new Set(), lines = g.blocks.map((b) => (b.build && !b.build.b.placeholder ? buildLines(b.build.b, seen) : []));
  const counts = g.blocks.map((b) => {
    const bl = lines[b.n - 1];
    return { n: b.n, intros: bl.filter((x) => x.kind === "intro").length, lines: bl.filter((x) => x.kind === "line").length,
      revisits: b.revisits.length + b.repeats.length, pairs: b.listening.length };
  });
  o.push(approved2 ? "# Health scenes 1 and 2: the block-by-block schedule (approved)" : "# Health scene 1: the block-by-block schedule", "");
  o.push(`North health pod (cym_n_for_eng, pod "health"), ${approved2 ? "scenes 1 and 2" : "scene 1"}, from the pieces Aran approved on ${approved.approval.date} (scene 1, review ${approved.approval.reviewPage}${approved2 ? `; scene 2, review ${approved2.approval.reviewPage}` : ""}). Text only: nothing here has been recorded or wired. Generated by tools/recording/health-scene-schedule/schedule.cjs; the same input gives the same page.`, "");
  o.push("## Summary", "");
  const nBuilds = g.scene1.reduce((a, L) => a + L.builds.filter((b) => !b.revisitOf).length, 0);
  const nRepeats = g.scene1.reduce((a, L) => a + L.builds.filter((b) => b.revisitOf).length, 0);
  o.push(`- Scene 1 is ${g.scene1.length} professional lines (pairs P1 to P${g.scene1.length}), built as ${nBuilds} builds in blocks 1 to ${lastS1}${nRepeats ? `; its ${nRepeats} word-for-word repeat sentences are revisits of their first build, not builds` : ""}.`);
  if (approved2) {
    const n2 = g.scene2.reduce((a, L) => a + L.builds.filter((b) => !b.revisitOf).length, 0), r2 = g.scene2.reduce((a, L) => a + L.builds.filter((b) => b.revisitOf).length, 0);
    o.push(`- Scene 2 (the nurse's ${g.scene2.length} lines, pairs Q1 to Q${g.scene2.length}) is from the pieces Aran approved on ${approved2.approval.date} (review ${approved2.approval.reviewPage}): ${n2} builds, starting in block ${lastS1 + 1} straight after scene 1's last build; its ${r2} word-for-word repeat sentences are revisits, not builds. Scene 2 drops out in block ${g.dropBlock2}. The page runs to block ${g.blocks.length}.`);
    o.push(`- Aran's own wording is used verbatim for scene 1's seven and scene 2's four intros (sy 'mlaen, ylwch, 'ta, mi fedar); the mai chi gloss is as proposed. Scene 2's nurse is Nyrs Rhys, the patient Gwen Hughes; patient names are in no build.`);
  } else
  o.push(`- Scene 2's builds start in block ${lastS1 + 1}, straight after scene 1's last build, and overlap its listening tail (shown as placeholders: scene 2 has no pieces yet).`);
  o.push(`- Scene 1's first pair arrives in block ${Math.min(...g.blocks.filter((b) => b.listening.length).map((b) => b.n))}. Scene 1 drops out in block ${g.dropBlock}, followed by the reminder. The page runs to block ${g.blocks.length}.`);
  o.push(`- Most pairs in one block: ${Math.max(...counts.map((c) => c.pairs))}. Longest build: ${Math.max(...counts.map((c) => c.lines))} practice lines plus intros.`);
  o.push(`- Compared with the plan's table (34 builds, drop-out in block 45): the approved splits make ${nBuilds} builds, so everything after block 1 moves later and the drop-out is block ${g.dropBlock}.`, "");
  o.push("## Choices the plan leaves open (each is one named constant in the generator; say if you want any changed)", "");
  o.push(REPLAY_INTRO_FOR_REPEATED_PIECE
    ? `1. A piece already introduced in an earlier build gets its intro again when a later build reaches it (REPLAY_INTRO_FOR_REPEATED_PIECE = true).`
    : `1. A piece already introduced in an earlier build gets no fresh intro when a later build reaches it; the build goes straight into it (Aran, 2026-12-02; REPLAY_INTRO_FOR_REPEATED_PIECE = false).`);
  o.push(PLAY_DUPLICATE_BUILDS
    ? `2. The five word-for-word repeat builds (s08a, s14a, s14c, s24a, s30a) are built again (PLAY_DUPLICATE_BUILDS = true).`
    : `2. The five word-for-word repeat sentences (s08a, s14a, s14c, s24a, s30a) are not built again: each is one revisit of its first build, in the block where it would have been built (Aran, 2026-12-02; PLAY_DUPLICATE_BUILDS = false).`);
  o.push("3. A revisit is the whole build's English then its Welsh, once (for a split line, each build is revisited on its own).");
  o.push("4. The \"English for B\" in a pair is the pod line's own English. A is the whole recorded professional line, even where it was built in parts.");
  if (approved2) o.push("5. Scene 2's builds are the approved pieces in scene2-approved.json, not mechanical splits. A piece scene 1 already taught is not introduced again.");
  else o.push("5. Scene 2's placeholder builds are its professional lines split mechanically at full stops and question marks, as in the plan's 3.9. Its real splits will come from its own review page and will move scene 2's pair blocks.");
  o.push("6. Nothing else is in a build: no review of other material inside it (plan 3.3). A pair plays its stage-8 block once and then drops out of the listening (Aran, 3 Dec 2026); a scene drops out, with the reminder, in the block its last pair plays stage 8. Nothing extra is added.", "");
  o.push("## What a pair plays at each stage (plan 3.4)", "");
  for (let s = 1; s <= FINAL_STAGE; s++) o.push(`- Stage ${s}: ${STAGES[s].join(", ")}`);
  o.push("", "## The pairs", "");
  for (const L of [...g.scene1, ...g.scene2]) {
    o.push(`- **${L.pair}** (${L.id}; ${L.scene === 1 ? "built as " + L.builds.map((b) => b.revisitOf ? `${b.label} (a revisit of ${b.revisitOf})` : b.label).join(", ") : L.builds.length + " placeholder builds"})`);
    o.push(`  - A: ${L.A.known_text} → ${L.A.target_text}`);
    o.push(`  - B: ${L.B.known_text} → ${L.B.target_text}`);
  }
  o.push("", "## Line counts per block", "", "| Block | Build | Intros | Build lines | Revisits | Pairs |", "|---|---|---|---|---|---|");
  for (const b of g.blocks) { const c = counts[b.n - 1]; o.push(`| ${b.n} | ${b.build ? b.build.b.label : "none"} | ${c.intros} | ${b.build && b.build.b.placeholder ? "(scene 2)" : c.lines} | ${c.revisits} | ${c.pairs}${b.reminder ? " + drop-out + reminder" : ""} |`); }
  o.push("");
  for (const b of g.blocks) {
    o.push(`## Block ${b.n}`, "");
    if (b.build) {
      const B = b.build.b;
      if (B.placeholder) o.push(`**Build: ${B.label}** (placeholder; ${B.cy})`, "");
      else {
        o.push(`**Build ${B.label}: ${B.en} → ${B.cy}**`, "");
        for (const x of lines[b.n - 1]) o.push(x.kind === "intro" ? `- _Intro:_ ${x.text}` : `- ${x.text}`);
        o.push("");
      }
    } else o.push("**Build:** none", "");
    if (b.revisits.length || b.repeats.length) {
      o.push("**Revisits (oldest first)**", "");
      for (const r of b.revisits) o.push(r.placeholder ? `- ${r.label}` : `- ${r.label}: ${line(r.en, r.cy)}`);
      for (const r of b.repeats) o.push(`- ${r.label} (in place of the repeat build ${r.insteadOf}): ${line(r.en, r.cy)}`);
      o.push("");
    }
    if (b.listening.length) {
      o.push("**Listening**", "", "- Listening intro");
      for (const p of b.listening) o.push(`- ${p.L.pair} stage ${p.stage}: ${STAGES[p.stage].join(", ")}`);
      o.push("- Listening outro");
      if (b.reminder) o.push(`- **Scene ${b.drops.join(", ")} drops out here.** Reminder: "${REMINDER}"`);
      o.push("");
    }
  }
  return o.join("\n") + "\n";
}

// ---------------------------------------------------------------------------------------------------------------
// --all: every scene of the pod (1 .. 23), each from its approved file, else its proposed one (scene-lib's
// priorScenes; scenes 1 and 2 are approved). The same block rule as above, generalised to N scenes; the old 1+2 and
// --scene1-only pages are untouched. One rule the two-scene page never needed: a line whose every build is a word-for-
// word repeat of an earlier build has no build of its own, so its pair arrives PAIR_DELAY blocks after the block that
// played the repeat (as a revisit), exactly as if that repeat had been its last build.
// --track nurse|doctor (Aran, 2026-12-03): speaking mode offers the pod as two separate options, Health (nurse) =
// scenes 1-12 and Health (doctor) = scenes 13-23; each track is its own helix from its own block 1 (scene-lib TRACKS).
function loadAll(upTo = 23, { track } = {}) {
  const { priorScenes, TRACKS } = require("./scene-lib.cjs");
  const t = track ? TRACKS[track] : null;
  if (track && !t) throw new Error(`--track must be ${Object.keys(TRACKS).join(" or ")}, not '${track}'`);
  return priorScenes(t ? t.last + 1 : upTo + 1, { from: t ? t.first : 1 }).map(({ scene: n, file, data }) => ({
    n, file, data, podLines: JSON.parse(fs.readFileSync(here(`scene${n}-pod-lines.json`), "utf8")).lines,
  }));
}

/** booth-counted recordings per scene: all Welsh / NEW Welsh (not on any earlier scene's list), NEW intros likewise */
function sceneCounts(all) {
  const { sceneLinesOf } = require("../../../services/voice-engine/health-card.cjs");
  const kw = new Set(), ki = new Set();
  return all.map(({ n, data }) => {
    const r = sceneLinesOf(data);
    const c = { n, welsh: r.welsh.length, newWelsh: r.welsh.filter((x) => !kw.has(x.key)).length, newIntros: r.intros.filter((x) => !ki.has(x.key)).length };
    for (const x of r.welsh) kw.add(x.key); for (const x of r.intros) ki.add(x.key);
    return c;
  });
}

function generateAll(all) {
  const scenes = all.map(({ n, data, podLines }) => sceneLines(podLines, (l) => {
    const bs = data.sentences.filter((s) => s.line === l.id.split(":").pop()).flatMap((s) => s.builds.map((b) => ({ ...b, label: b.id, ...(b.duplicateOf ? { revisitOf: b.duplicateOf } : {}) })));
    if (!bs.length) throw new Error(`scene ${n}: no builds for ${l.id}`); return bs;
  }, n));
  const flat = scenes.flat();
  const order = flat.flatMap((L) => L.builds.map((b) => ({ b, L })));
  const firstBuild = new Map(order.filter((o) => !o.b.revisitOf).map((o) => [o.b.label, o.b]));
  const repeatOf = new Map(order.filter((o) => o.b.revisitOf).map((o) => [o.b.label, o.b.revisitOf]));
  let oi = 0;
  const built = [], pairs = [], blocks = [], drop = new Map(), repeatBlock = new Map();
  const arrivalBlock = (L) => {
    const r = L.builds.filter((b) => !b.revisitOf);
    if (r.length) { const rec = built.find((x) => x.b === r[r.length - 1]); return rec ? rec.block + PAIR_DELAY : null; }
    const last = L.builds[L.builds.length - 1];
    return repeatBlock.has(last.label) ? repeatBlock.get(last.label) + PAIR_DELAY : null;
  };
  for (let blk = 1; ; blk++) {
    const block = { n: blk, build: null, revisits: [], repeats: [], listening: [], reminder: false, drops: [] };
    while (order[oi] && order[oi].b.revisitOf) {
      // a repeat of a repeat (13.13a -> 13.01a -> t12a) is a repeat of the first real build
      const o = order[oi++]; let root = o.b.revisitOf; for (let i = 0; i < 20 && repeatOf.has(root); i++) root = repeatOf.get(root);
      o.b.revisitOf = root; const fb = firstBuild.get(root);
      if (!fb) throw new Error(`${o.b.label}: repeat of ${o.b.revisitOf}, which is not built`);
      block.repeats.push({ ...fb, label: o.b.revisitOf, insteadOf: o.b.label }); repeatBlock.set(o.b.label, blk);
    }
    const next = order[oi]; if (next) { oi++; block.build = next; }
    for (const r of built) if (r.revisits < REVISITS_PER_BUILD) { r.revisits++; block.revisits.push(r.b); }
    if (next) built.push({ b: next.b, L: next.L, block: blk, revisits: 0 });
    for (const L of flat) if (!pairs.some((p) => p.L === L) && arrivalBlock(L) === blk) pairs.push({ L, arrive: blk });
    const stageOf = (p) => 1 + Math.floor((blk - p.arrive) / BLOCKS_PER_STAGE);
    for (const p of pairs) if (stageOf(p) <= FINAL_STAGE) block.listening.push({ L: p.L, stage: stageOf(p) });
    for (const sc of scenes) {
      const s = sc[0].scene; if (drop.has(s)) continue;
      const arrived = pairs.filter((p) => p.L.scene === s);
      if (arrived.length === sc.length && arrived.every((p) => stageOf(p) >= FINAL_STAGE)) { block.drops.push(s); block.reminder = true; drop.set(s, blk); }
    }
    blocks.push(block);
    if (drop.size === scenes.length && blk >= Math.max(...drop.values()) + BLOCKS_AFTER_DROPOUT) break;
    if (blk > 5000) throw new Error("runaway");
  }
  return { scenes, blocks, drop };
}

function renderAll(all, g, { detail = false, track } = {}) {
  const o = [], counts = sceneCounts(all);
  const seen = new Set(), lines = g.blocks.map((b) => (b.build ? buildLines(b.build.b, seen) : []));
  const per = g.blocks.map((b) => ({ intros: lines[b.n - 1].filter((x) => x.kind === "intro").length, lines: lines[b.n - 1].filter((x) => x.kind === "line").length, revisits: b.revisits.length + b.repeats.length, pairs: b.listening.length }));
  const blocksOf = (s) => g.blocks.filter((b) => b.build && b.build.L.scene === s).map((b) => b.n);
  const pairIn = (s) => Math.min(...g.blocks.filter((b) => b.listening.some((p) => p.L.scene === s)).map((b) => b.n));
  const status = (x) => (/approved/.test(x.file) ? "approved" : "proposed");
  const T = track && require("./scene-lib.cjs").TRACKS[track];
  o.push(T ? `# ${T.label}: health scenes ${T.first} to ${T.last}, block by block` : `# Health scenes 1 to ${all.length}: the whole second helix, block by block`, "");
  if (T) o.push(`One of two separate speaking-mode options (Health (nurse) = scenes 1-12, Health (doctor) = scenes 13-23). This track stands alone and starts at its own block 1: its pieces, ZUT and repeat builds are checked only against its own scenes${track === "doctor" ? ", and a piece the nurse track taught is introduced fresh here with the same English, Welsh and intro" : ""}.`, "");
  o.push(`North health pod (cym_n_for_eng, pod "health"), ${T ? "every scene of the track" : "every scene"}, each from its approved pieces where Aran has approved them and from the proposal otherwise (approved: scenes ${all.filter((x) => status(x) === "approved").map((x) => x.n).join(", ")}; proposed: scenes ${all.filter((x) => status(x) === "proposed").map((x) => x.n).join(", ") || "none"}). Text only: nothing here has been recorded or wired. Generated by tools/recording/health-scene-schedule/schedule.cjs ${T ? "--track " + track : "--all"}; the same input gives the same page. Same rules as the scenes 1 and 2 page: one build per block, each build revisited in the 3 blocks after it, a line's pair arrives ${PAIR_DELAY} blocks after its last build, one stage per block, a pair drops out after its stage-${FINAL_STAGE} block, a scene drops out (with the reminder) when its last pair plays stage ${FINAL_STAGE}.`, "");
  o.push("## Per scene", "", "Counts are the booth's own (health-card.cjs sceneLinesOf: every piece, chain step and build; repeat builds skipped; identical words folded). NEW = not already on any earlier scene's list.", "");
  o.push("| Scene | Status | Lines (pairs) | Builds | Repeat builds | Built in blocks | First pair | Drop-out block | Welsh recordings | NEW Welsh | NEW intros |", "|---|---|---|---|---|---|---|---|---|---|---|");
  let tW = 0, tI = 0, tB = 0;
  g.scenes.forEach((sc, i) => {
    const s = sc[0].scene, bl = blocksOf(s), c = counts[i];
    const nb = sc.reduce((a, L) => a + L.builds.filter((b) => !b.revisitOf).length, 0), nr = sc.reduce((a, L) => a + L.builds.filter((b) => b.revisitOf).length, 0);
    tW += c.newWelsh; tI += c.newIntros; tB += nb;
    o.push(`| ${s} | ${status(all[i])} | ${sc.length} (${sc[0].pair}…${sc[sc.length - 1].pair}) | ${nb} | ${nr} | ${bl.length ? `${bl[0]}–${bl[bl.length - 1]}` : "none"} | ${pairIn(s)} | ${g.drop.get(s)} | ${c.welsh} | ${c.newWelsh} | ${c.newIntros} |`);
  });
  o.push(`| **all** | | ${g.scenes.flat().length} | ${tB} | | | | ${Math.max(...g.drop.values())} | | ${tW} | ${tI} |`, "");
  o.push(`- The last scene drops out in block ${Math.max(...g.drop.values())}; the page runs to block ${g.blocks.length}.`);
  o.push(`- Most pairs in one block: ${Math.max(...per.map((c) => c.pairs))}. Longest build: ${Math.max(...per.map((c) => c.lines))} practice lines plus intros. Most new intros in one build: ${Math.max(...per.map((c) => c.intros))}.`);
  o.push(`- A line whose every build is a word-for-word repeat of an earlier build has no build of its own: its pair arrives ${PAIR_DELAY} blocks after the block that played the repeat as a revisit.`, "");
  o.push("## Line counts per block", "", "| Block | Build | Intros | Build lines | Revisits | Pairs |", "|---|---|---|---|---|---|");
  for (const b of g.blocks) { const c = per[b.n - 1]; o.push(`| ${b.n} | ${b.build ? b.build.b.label : "none"} | ${c.intros} | ${c.lines} | ${c.revisits} | ${c.pairs}${b.reminder ? ` + scene ${b.drops.join(", ")} drops out + reminder` : ""} |`); }
  o.push("");
  if (detail) for (const b of g.blocks) {
    o.push(`## Block ${b.n}`, "");
    if (b.build) { const B = b.build.b; o.push(`**Build ${B.label}: ${B.en} → ${B.cy}**`, ""); for (const x of lines[b.n - 1]) o.push(x.kind === "intro" ? `- _Intro:_ ${x.text}` : `- ${x.text}`); o.push(""); }
    else o.push("**Build:** none", "");
    if (b.revisits.length || b.repeats.length) {
      o.push("**Revisits (oldest first)**", "");
      for (const r of b.revisits) o.push(`- ${r.label}: ${line(r.en, r.cy)}`);
      for (const r of b.repeats) o.push(`- ${r.label} (in place of the repeat build ${r.insteadOf}): ${line(r.en, r.cy)}`);
      o.push("");
    }
    if (b.listening.length) {
      o.push("**Listening**", "", "- Listening intro");
      for (const p of b.listening) o.push(`- ${p.L.pair} stage ${p.stage}: ${STAGES[p.stage].join(", ")}`);
      o.push("- Listening outro");
      if (b.reminder) o.push(`- **Scene ${b.drops.join(", ")} drops out here.** Reminder: "${REMINDER}"`);
      o.push("");
    }
  }
  return o.join("\n") + "\n";
}

const argOf = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
if (require.main === module && (process.argv.includes("--all") || process.argv.includes("--track"))) {
  const track = argOf("--track"), all = loadAll(23, { track });
  process.stdout.write(renderAll(all, generateAll(all), { detail: process.argv.includes("--detail"), track }));
} else if (require.main === module) {
  const [a = here("scene1-approved.json"), l1 = here("scene1-pod-lines.json"), l2 = here("scene2-pod-lines.json")] = process.argv.slice(2).filter((x) => !x.startsWith("--"));
  const approved = JSON.parse(fs.readFileSync(a, "utf8"));
  const approved2 = fs.existsSync(here("scene2-approved.json")) && !process.argv.includes("--scene1-only") ? JSON.parse(fs.readFileSync(here("scene2-approved.json"), "utf8")) : null;
  const g = generate(approved, JSON.parse(fs.readFileSync(l1, "utf8")).lines, JSON.parse(fs.readFileSync(l2, "utf8")).lines, approved2);
  process.stdout.write(render(approved, g, approved2));
}
module.exports = { buildLines, generate, render, STAGES, loadAll, sceneCounts, generateAll, renderAll };
