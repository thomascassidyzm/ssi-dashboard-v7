// scene-lib.cjs: the shared authoring kit for health scenes 3 onward (North, cym_n_for_eng, pod "health").
// It is author-scene2.cjs's helpers and stop-checks made CUMULATIVE: every scene is built ON everything before it.
//
//   const { scene } = require("./scene-lib.cjs");
//   const A = scene(5);                 // loads scene1-approved, scene2-approved, then scene3..4 (approved, else proposed);
//                                       // scene(15) loads scenes 13..14 only: the doctor track stands alone (TRACKS)
//   const { P, R, B, dupe, add, flag } = A;
//   add("01", "SC05-F01-S01", "<Welsh sentence as in recast_text>", "<English>", [B(...), ...], ["note", ...]);
//   A.finish({ GLOSS, glossOffer, EXACT_INTROS });   // checks; writes scene5-proposed.json when run as a script
//
// Aran's rules, enforced here (scene 1 and 2 rulings, 2026-12-02, carried to every later scene):
//  - Only the professional's lines are practised (Nyrs Rhys, or the Doctor). add() refuses a patient line.
//  - An already-met piece is NEVER introduced again. R(en) takes it from the earlier scene as Aran approved it (its
//    intro too), marked revisitOf. P() with the same English AND the same Welsh as an earlier scene's piece becomes that
//    revisit by itself (so scenes authored side by side stay consistent once run in order).
//  - ZUT, cumulative: one English prompt -> one Welsh form (as introduced) across scene 1 .. this scene. A clash fails.
//  - A build whose Welsh repeats an earlier build word for word (any scene) is a revisit (duplicateOf), not a rebuild.
//  - Intros plain ("The Welsh for X is Y. Y.", plain-intros.cjs); a short gloss only for GLOSS keys, listed for Aran.
//  - Standalone pieces unmutated: a piece met mutated carries introCy (its standalone form); MUTATED-STANDALONE
//    (mutation-guard.cjs, cs #973) fails a piece or build that would be said alone opening on a mutation.
//  - Every build must tile (pieces in order = the build) and sit inside its pod line's recast_text.
"use strict";
const fs = require("fs");
const path = require("path");
const { plainIntro } = require("./plain-intros.cjs");
const { mutatedStandaloneErrors } = require("./mutation-guard.cjs");

const here = (f) => path.join(__dirname, f);
const welshOf = (p) => p.introCy || p.cy;
const keyOf = (p) => `${p.en}|${welshOf(p)}`;
const cap = (x) => x.replace(/^./, (c) => c.toUpperCase());
// contractions 'n / 'ch / 'r undone on both sides; the pod's 'jyst' is built 'jesd' (Aran's ruling), so one word here
const norm = (x) => x.toLowerCase().replace(/[—–,:;?.!"]/g, " ").replace(/'n /g, " yn ").replace(/'ch /g, " eich ").replace(/(\S)'r /g, "$1 y ")
  .replace(/\bjyst\b/g, "jesd").replace(/\s+/g, " ").trim();
const PRO = /^(Nyrs|Nurse|Doctor)/;

// TWO TRACKS (Aran, 2026-12-03): speaking mode offers the pod as two separate options, Health (nurse) = scenes 1-12
// and Health (doctor) = scenes 13-23. The doctor track stands alone: a doctor scene is built ONLY on the doctor
// scenes before it (its ZUT, REPEAT-INTRO and repeat-build checks see nothing of the nurse track), and a piece the
// nurse track taught is introduced FRESH in the doctor track with the nurse track's exact English, Welsh and intro.
const TRACKS = { nurse: { first: 1, last: 12, label: "Health (nurse)" }, doctor: { first: 13, last: 23, label: "Health (doctor)" } };
const trackOf = (n) => (n >= TRACKS.doctor.first ? "doctor" : "nurse");

/** The scenes before n IN n's TRACK, in order: [{scene, file, data}]. Scenes 1 and 2 are approved; later ones approved
 *  if present, else proposed. from: the first scene to load (default: the first scene of n's track).
 *  strict (default true when env HEALTH_STRICT=1): a missing earlier scene fails. */
function priorScenes(n, { strict = process.env.HEALTH_STRICT === "1", from = TRACKS[trackOf(Math.min(n, 23))].first } = {}) {
  const out = [];
  for (let k = from; k < n; k++) {
    const f = [`scene${k}-approved.json`, `scene${k}-proposed.json`].find((x) => fs.existsSync(here(x)));
    if (!f) { if (strict || k <= 2 || k === from) throw new Error(`scene ${k} has no approved or proposed file`); continue; }
    out.push({ scene: k, file: f, data: JSON.parse(fs.readFileSync(here(f), "utf8")) });
  }
  return out;
}

function scene(n, opts = {}) {
  const prior = priorScenes(n, opts);
  const podLines = JSON.parse(fs.readFileSync(here(`scene${n}-pod-lines.json`), "utf8"));
  const lineOf = Object.fromEntries(podLines.lines.map((l) => [l.id.split(":").pop(), l]));
  // earlier pieces by English (first introduction wins: that is the one with the spoken intro) and earlier builds by Welsh
  const byEn = new Map(), buildOfEn = new Map(), sceneOfEn = new Map(), builds = new Map();
  for (const { scene: k, data } of prior) for (const s of data.sentences) for (const b of s.builds) {
    if (!b.duplicateOf && !builds.has(norm(b.cy))) builds.set(norm(b.cy), { id: b.id, en: b.en, scene: k });
    for (const p of b.pieces) if (!byEn.has(p.en)) {
      // a piece that is itself a revisit points at its first introduction already
      byEn.set(p.en, p); buildOfEn.set(p.en, p.revisitOf || b.id); sceneOfEn.set(p.en, k);
    }
  }
  // the doctor track: the nurse track's pieces by English, so a piece it taught is introduced fresh here, the same way
  const track = trackOf(n), carryEn = new Map();
  if (track === "doctor") for (const { scene: k, data } of priorScenes(TRACKS.nurse.last + 1, { ...opts, from: TRACKS.nurse.first }))
    for (const s of data.sentences) for (const b of s.builds) for (const p of b.pieces) if (!carryEn.has(p.en)) carryEn.set(p.en, { p, scene: k, build: p.revisitOf || b.id });
  /** a nurse-track piece introduced fresh in the doctor track: same English, same Welsh, same intro */
  const carried = (c, cyHere, note) => {
    const out = { cy: cyHere || c.p.cy, en: c.p.en, introCy: welshOf(c.p), intro: c.p.intro, carriedFrom: c.build, carriedScene: c.scene };
    if (out.introCy === out.cy) delete out.introCy;
    if (c.p.exactIntro) out.exactIntro = true;
    if (note) out.note = note;
    return out;
  };
  const errs = [], warns = [], flags = [];
  const revisitOfPrior = (en, cyHere, note) => {
    const p = byEn.get(en);
    if (!p && carryEn.has(en)) return carried(carryEn.get(en), cyHere, note);
    if (!p) throw new Error(`scene ${n}: no earlier piece for '${en}'`);
    // a carried piece's first doctor-track sentence may hold it mutated ('olwg'); its default form stays the nurse
    // track's first one, as when the doctor scenes were built on every earlier scene
    const base = p.carriedFrom && carryEn.has(en) ? carryEn.get(en).p.cy : p.cy;
    const out = { cy: cyHere || base, en: p.en, introCy: welshOf(p), intro: p.intro, revisitOf: buildOfEn.get(en), revisitScene: sceneOfEn.get(en) };
    if (out.introCy === out.cy) delete out.introCy;
    if (note) out.note = note;
    return out;
  };
  /** a piece: (Welsh as in the sentence, English, standalone form if it differs, note). Same English + same Welsh as an
   *  earlier scene's piece -> that piece, revisited (never introduced again). */
  const P = (cy, en, introCy, note) => {
    const p = { cy, en, ...(introCy ? { introCy } : {}), ...(note ? { note } : {}) };
    const e = byEn.get(en);
    if (e && welshOf(e) === welshOf(p)) return revisitOfPrior(en, cy, note);
    const c = !e && carryEn.get(en);
    if (c && welshOf(c.p) === welshOf(p)) return carried(c, cy, note);
    return p;
  };
  /** an earlier scene's piece met again, optionally in a different (mutated / contracted) form here */
  const R = (en, cyHere, note) => revisitOfPrior(en, cyHere, note);
  const B = (cy, en, pieces, chains, extra = {}) => ({ id: null, cy, en, pieces, chains, ...extra });
  /** a word-for-word repeat of a build met earlier in THIS scene (cross-scene repeats are found by themselves) */
  const dupe = (b, of) => ({ ...b, id: null, duplicateOf: of });
  /** a note for the top of the review page: kind 'pod-text' (a pod line that looks wrong; the pod is never changed
   *  here), 'boundary' (a scene-boundary call), or 'other' */
  const flag = (kind, line, text) => flags.push({ kind, line, text });

  const S = [];
  const add = (id, line, cy, en, bs, notes = []) => {
    const live = lineOf[line];
    if (!live) throw new Error(`${n}.${id}: no pod line ${line} in scene ${n}`);
    if (!PRO.test(live.speaker)) throw new Error(`${n}.${id}: ${line} is ${live.speaker}'s line; only the professional's lines are practised`);
    const sid = `${n}.${id}`;
    if (!norm(live.recast_text).includes(norm(cy))) errs.push(`${sid}: '${cy}' is not in ${line}'s text`);
    S.push({ id: sid, line, speaker: live.speaker, cy, en, builds: bs.map((b, i) => ({ ...b, id: bs.length > 1 ? sid + "abcdefghij"[i] : sid + "a" })), notes });
  };

  function finish({ GLOSS = {}, glossOffer = {}, EXACT_INTROS = {} } = {}) {
    // word-for-word repeat builds (any earlier scene, or earlier in this scene) become revisits by themselves
    const seenHere = new Map();
    for (const s of S) for (const b of s.builds) {
      const k = norm(b.cy);
      if (!b.duplicateOf) {
        const prev = builds.get(k) || seenHere.get(k);
        if (prev) { b.duplicateOf = prev.id; b.autoDuplicate = true; }
        else seenHere.set(k, { id: b.id });
      }
    }
    for (const s of S) for (const b of s.builds) {
      if (b.chains.length !== Math.max(0, b.pieces.length - 1)) errs.push(`${b.id} chains ${b.chains.length} pieces ${b.pieces.length}`);
      const j = norm(b.pieces.map((p) => p.cy).join(" ")), c = norm(b.cy);
      if (j !== c) errs.push(`TILE ${b.id} | ${j} | ${c}`);
      if (!norm(s.cy).includes(c)) errs.push(`BUILD-NOT-IN-SENTENCE ${b.id}`);
      if (b.duplicateOf && !b.autoDuplicate && !s.builds.concat(...S.map((x) => x.builds)).some((x) => x.id === b.duplicateOf && norm(x.cy) === c)) errs.push(`DUPE ${b.id}: not word for word ${b.duplicateOf}`);
    }
    // ZUT across scene 1 .. n: one English piece -> one Welsh form (as introduced)
    const zut = new Map(), byWelsh = new Map();
    const addZ = (p, where) => {
      const k = p.en.toLowerCase(); (zut.get(k) || zut.set(k, new Map()).get(k)).set(welshOf(p), where);
      const w = welshOf(p).toLowerCase(); (byWelsh.get(w) || byWelsh.set(w, new Map()).get(w)).set(p.en, where);
    };
    for (const { scene: k, data } of prior) for (const s of data.sentences) for (const b of s.builds) for (const p of b.pieces) addZ(p, `scene ${k} ${b.id}`);
    for (const s of S) for (const b of s.builds) for (const p of b.pieces) addZ(p, b.id);
    for (const [k, v] of zut) if (v.size > 1) errs.push(`ZUT '${k}' -> ${[...v].map(([w, at]) => `${w} (${at})`).join(" / ")}`);
    // the same Welsh taught under two Englishes is allowed (ZUT is one English -> one Welsh) but worth a look
    for (const [w, v] of byWelsh) if (v.size > 1) warns.push(`same Welsh '${w}' under ${[...v].map(([e, at]) => `'${e}' (${at})`).join(" / ")}`);
    for (const s of S) for (const b of s.builds) for (const p of b.pieces) if (!p.revisitOf && byEn.has(p.en)) errs.push(`REPEAT-INTRO ${b.id} '${p.en}' was met in scene ${sceneOfEn.get(p.en)}: use R()`);
    const used = (k) => S.some((s) => s.builds.some((b) => b.pieces.some((p) => !p.revisitOf && !p.carriedFrom && keyOf(p) === k)));
    for (const k of Object.keys(EXACT_INTROS)) if (!used(k)) errs.push(`EXACT ${k} matches no new piece`);
    for (const k of Object.keys(GLOSS)) if (!used(k)) errs.push(`GLOSS ${k} matches no new piece`);
    // MUTATED-STANDALONE (Aran, cs #973: a mutation only with its trigger in the same item): a piece said alone, or a
    // build, may not open on a mutated word with no trigger. Give the piece its radical as introCy (P(..., introCy)).
    const lexTexts = [...prior.flatMap(({ data }) => data.sentences), ...S].flatMap((s) => [s.cy, ...s.builds.flatMap((b) => b.pieces.flatMap((p) => [p.cy, p.introCy]))]);
    errs.push(...mutatedStandaloneErrors(S, lexTexts.concat(podLines.lines.map((l) => l.recast_text || l.target_text))));
    if (errs.length) { const e = new Error(`scene ${n}:\n` + errs.join("\n")); e.errs = errs; throw e; }

    for (const s of S) for (const b of s.builds) for (const p of b.pieces) {
      if (p.revisitOf || p.carriedFrom) continue;
      const g = GLOSS[keyOf(p)];
      if (EXACT_INTROS[keyOf(p)]) { p.intro = EXACT_INTROS[keyOf(p)]; p.exactIntro = true; continue; }
      p.intro = g && g[0] ? `The Welsh for ${p.en}, ${g[0]}, is ${welshOf(p)}. ${cap(welshOf(p))}.` : plainIntro(p);
      if (g) p.glossCall = { proposed: p.intro, why: g[1], ...(g[0] ? {} : { offered: `The Welsh for ${p.en}, ${glossOffer[keyOf(p)]}, is ${welshOf(p)}. ${cap(welshOf(p))}.` }) };
    }
    const out = {
      scene: n, track, podId: "cym_n_for_eng:health", readFrom: podLines.readFrom,
      builtOn: prior.map((x) => x.file),
      practisedSpeaker: [...new Set(S.map((s) => s.speaker))].join(", "),
      status: "proposed", flags, sentences: S,
    };
    return { out, warns };
  }

  /** run as a script: finish, write scene<n>-proposed.json (or argv[2]), print counts */
  function main(cfg, mod) {
    let r;
    try { r = finish(cfg); } catch (e) { console.error(e.message); process.exit(1); }
    if (require.main === mod) {
      fs.writeFileSync(process.argv[2] || here(`scene${n}-proposed.json`), JSON.stringify(r.out, null, 1) + "\n");
      const all = r.out.sentences.flatMap((s) => s.builds), pcs = all.filter((b) => !b.duplicateOf).flatMap((b) => b.pieces);
      console.log(`scene ${n}: sentences ${r.out.sentences.length} builds ${all.length} (repeat builds ${all.filter((b) => b.duplicateOf).length}) pieces ${pcs.length} revisit pieces ${pcs.filter((p) => p.revisitOf).length} (built on ${r.out.builtOn.join(", ")})`);
      for (const w of r.warns) console.error("note:", w);
    }
    return r.out;
  }

  return { n, track, prior, podLines, lineOf, P, R, B, dupe, add, flag, finish, main, byEn };
}

module.exports = { scene, priorScenes, norm, welshOf, keyOf, TRACKS, trackOf };
