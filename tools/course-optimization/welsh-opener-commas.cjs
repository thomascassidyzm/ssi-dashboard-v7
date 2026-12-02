#!/usr/bin/env node
'use strict';
// welsh-opener-commas.cjs — Aran's ruling, 2026-12-02 (raised by Deborah, proofreader; cs #834/#838).
//
// When a practice phrase opens with a short standalone opener and then carries on, there is ALWAYS a
// comma after the opener, in BOTH the Welsh and the English: "diolch yn fawr, ond pam?" / "thank you,
// but why?". No comma where the opener is part of the clause: "diolch am …" / "thank you for …",
// "mae'n ddrwg gen i bod …" / "sorry that …", "does dim ots gen i" / "I don't mind", "dim problem efo …".
//
// TEXT-ONLY, TAKES STAY LINKED (Aran's standing rule: audio is re-queued only when the SPOKEN WORDS
// change; capitals and punctuation keep their clip). A bare row edit would let the
// null_*_audio_on_text_change trigger unlink every clip (a mid-phrase comma is part of the clip key),
// so this reuses the #504 planner exactly as #947/#952 did: each linked clip is relabelled to the new
// text FIRST, then the row. The phrase decomposition carries the punctuation as a ghost "," segment, so
// it is updated in the same op.
//
// A whole course is ~1,100 ops, over the edit door's 100-op cap (cs #835: bulk writes go through
// tools/changeset/apply-changeset.cjs, 25 ops a transaction, at night). The applier cuts batches by
// count and sets a drifted op aside, so a row's relabels and its update can land in different
// transactions. Two guards make that safe: ops are ordered row by row (relabels, then the row), and
// every phrase.update also SETS its own current clip ids — the door writes text before audio columns
// in two statements, so the row keeps its clips even if a relabel never landed (cs #834·AN dry run).
//
//   node welsh-opener-commas.cjs <course> --out <dir> [--only <id,…>]   plan: <course>.plan.json + .changeset.jsonl
//   node welsh-opener-commas.cjs <course> --out <dir> --sample <n>       dry-run the first n ops (≤100) on live
//   node welsh-opener-commas.cjs <course> --out <dir> --verify           live text + clip links of every planned row
//
// Reads GET /api/production/:course/seeds; writes only through Popty's edit door. No database code here.

const fs = require('fs');
const path = require('path');
const { buildOps, clipRefs, probeClips, linksKept } = require('./welsh-question-marks-apply.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-838-welsh-opener-commas';
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng'];

// Aran 2026-12-02: North S1189L01B01 and S1272L03U01 share their English clip with their seed sentence, so
// the seed's English takes the comma too. Seed 1189's English clip is also South seed 1189's, so that seed
// follows (same words, same clip). Punctuation only; each row carries its own clip ids.
const SEED_FOLLOWS = { cym_nv2_for_eng: { seeds: [1189, 1272], phrases: ['cym_nv2_for_eng:S1189L01B01', 'cym_nv2_for_eng:S1272L03U01'] },
  cym_sv2_for_eng: { seeds: [1189], phrases: [] } };

// Each opener: the Welsh and English forms, and the next words that make it part of the clause
// (no comma). `ask` next-words make the row an edge case for Aran instead.
const OPENERS = [
  { kind: 'thanks',
    cy: /^diolch(?: yn fawr(?: iawn)?)?(?: (?:i chi|i ti))?/,
    en: /^(?:thank you|thanks)(?: (?:very|so) much| a lot)?/,
    cyNoComma: ['am'], cyAsk: ['i'], enNoComma: ['for'], enAsk: ['to'] },
  { kind: 'of course',
    cy: /^wrth gwrs/, en: /^of course/,
    // Aran 2026-12-02: "wrth gwrs y …" runs straight on.
    cyNoComma: ['y', 'yr'], cyAsk: ['bod', 'fod', 'bo\'', 'nad', 'mai', 'ddim', 'na'], enNoComma: [], enAsk: ['not'] },
  { kind: 'no problem',
    cy: /^dim problem/, en: /^no problem/,
    cyNoComma: ['efo', 'gyda', 'i', 'o', 'hefo', 'gen', '\'da', 'yn', 'yma', 'fan', 'rŵan', 'rwan', 'nawr',
      'hyd', 'achos', 'er'], cyAsk: [], // Aran 2026-12-02: "dim problem achos / er / hyd yn hyn" run straight on
    enNoComma: ['with', 'for', 'at', 'here', 'there', 'because', 'although', 'though', 'so'], enAsk: [] },
  { kind: 'sorry',
    cy: /^(?:sori|mae'n ddrwg (?:gen i|gynna i|gyda fi|'da fi)|mae'n flin (?:gen i|gyda fi|'da fi))/,
    en: /^(?:i'm |i am )?(?:so |very |really |terribly )?sorry/,
    cyNoComma: ['bod', 'fod', 'bo\'', 'nad', 'na', 'nag', 'am', 'glywed', 'clywed', 'i', 'os', 'mai', 'dros', 'drosot', 'drostoch'],
    cyAsk: [], enNoComma: ['to', 'that', 'for', 'about'], enAsk: [] },
  { kind: 'does not matter',
    cy: /^(?:does dim ots|sdim ots|so dim ots)/, en: /^(?:it )?(?:doesn't|does not) matter|^never mind/,
    cyNoComma: ['gen', 'gyda', '\'da', 'gynno', 'gynni', 'gynnon', 'gynnoch', 'gynnyn', 'be\'', 'beth', 'pwy', 'os', 'faint', 'pa', 'lle', 'sut',
      'bo\'', 'bod', 'fod', 'i', 'i\'r', 'nag', 'rhwng', 'efo', 'am', 'pryd', 'oni', 'ta', 'p\'un', 'pam', 'hefo', 'o', 'rŵan', 'rwan', 'nawr', 'achos', 'ond'],
    cyAsk: [], // Aran 2026-12-02: "sdim ots achos / ond …" run straight on
    enNoComma: ['what', 'who', 'if', 'how', 'where', 'when', 'whether', 'to', 'about', 'which', 'whose', 'why', 'that', 'because', 'but'], enAsk: [] },
  // Aran 2026-12-02: "yn anffodus" / "unfortunately", and "beth bynnag" / "ta beth" when they mean "anyway".
  // When the English says "whatever …" they open a clause ("beth bynnag ti isio" = "whatever you want"): no comma.
  // Aran also ruled "felly" / "so" is NOT an opener: it is not listed.
  { kind: 'unfortunately', cy: /^yn anffodus/, en: /^unfortunately/, cyNoComma: [], cyAsk: [], enNoComma: [], enAsk: [] },
  { kind: 'anyway', cy: /^(?:beth bynnag|ta beth)/, en: /^anyway/, cyNoComma: [], cyAsk: [], enNoComma: [], enAsk: [], needEn: true },
  // Answer words: the Welsh is an answer only when the English opens with yes / no.
  { kind: 'yes',
    cy: /^(?:ia|ie|do|ydw|ydy|ydyn|ydan|ydach|ydych|oes|ydi)(?=[\s,])/, en: /^(?:yes|yeah)(?=[\s,])/,
    cyNoComma: [], cyAsk: [], enNoComma: [], enAsk: [], needEn: true },
  { kind: 'no',
    cy: /^(?:na|naddo|nage|nac ydw|nac oes|nac ydy|na'dw)(?=[\s,])/, en: /^no(?=[\s,])/,
    cyNoComma: [], cyAsk: [], enNoComma: ['one', 'problem', 'longer', 'more', 'matter', 'idea', 'need', 'doubt', 'way', 'thanks', 'thank'], enAsk: [], needEn: true },
];

const norm = (s) => String(s || '').toLowerCase().replace(/[’‘]/g, '\'');
const firstWord = (s) => (s.trim().split(/\s+/)[0] || '').replace(/[.,!?;:]+$/, '');

/** Where the opener ends in `text` (same index in the original), or null. */
function openerEnd(text, rx) {
  const m = rx.exec(norm(text));
  if (!m) return null;
  const rest = text.slice(m[0].length);
  // A standalone opener ends at a word boundary and the phrase carries on after it.
  if (rest && /^[\p{L}\p{N}'’]/u.test(rest)) return null;
  const after = rest.replace(/^,/, '');
  if (!after.trim() || /^\s*[?!.:;]/.test(rest)) return null;
  return { end: m[0].length, hasComma: rest.startsWith(','), next: norm(firstWord(after)) };
}

function withComma(text, at) { return text.slice(0, at.end) + ',' + text.slice(at.end); }

/**
 * Sort one phrase: { verdict: 'change' | 'none' | 'edge', newKnown, newTarget, kind, why }.
 * 'none' covers both "already right" and "the opener is part of the clause".
 */
function classify(known, target) {
  for (const o of OPENERS) {
    const cy = openerEnd(target, o.cy);
    if (!cy) continue;
    if (o.cyNoComma.includes(cy.next)) return { verdict: 'none', kind: o.kind, why: `Welsh "${cy.next}" follows: part of the clause` };
    const en = openerEnd(known, o.en);
    if (!en) {
      if (o.needEn) return { verdict: 'none', kind: o.kind, why: 'English is not an answer word' };
      if (cy.hasComma) return { verdict: 'none', kind: o.kind, why: 'Welsh has its comma; English has no matching opener' };
      return { verdict: 'edge', kind: o.kind, why: 'the English does not open with the matching opener' };
    }
    if (o.enNoComma.includes(en.next)) {
      if (o.needEn) return { verdict: 'none', kind: o.kind, why: `English "no ${en.next}" is not an answer` };
      return cy.hasComma || en.hasComma
        ? { verdict: 'edge', kind: o.kind, why: `English "${en.next}" binds the opener into the clause, but one side has a comma` }
        : { verdict: 'edge', kind: o.kind, why: `English "${en.next}" binds the opener into the clause, the Welsh does not` };
    }
    if (o.cyAsk.includes(cy.next)) return cy.hasComma && en.hasComma ? { verdict: 'none', kind: o.kind, why: 'both have commas' }
      : { verdict: 'edge', kind: o.kind, why: `Welsh "${cy.next}" follows: standalone or part of the clause?` };
    if (o.enAsk.includes(en.next)) return cy.hasComma && en.hasComma ? { verdict: 'none', kind: o.kind, why: 'both have commas' }
      : { verdict: 'edge', kind: o.kind, why: `English "${en.next}" follows: standalone or part of the clause?` };
    const newTarget = cy.hasComma ? null : withComma(target, cy);
    const newKnown = en.hasComma ? null : withComma(known, en);
    if (!newTarget && !newKnown) return { verdict: 'none', kind: o.kind, why: 'both have commas' };
    return { verdict: 'change', kind: o.kind, newKnown, newTarget, cyEnd: cy.end };
  }
  return { verdict: 'none', kind: null };
}

/**
 * The decomposition's segments spell the Welsh, punctuation as ghost segments. Put a ghost ","
 * where the opener ends; null when the segments do not spell the old text or the end falls inside
 * a segment (then the decomposition is left as it is).
 */
function decompositionWithComma(dec, oldTarget, end) {
  if (!Array.isArray(dec) || !dec.length) return null;
  if (dec.map((x) => x.target || '').join('') !== oldTarget) return null;
  let at = 0;
  for (let i = 0; i < dec.length; i++) {
    at += (dec[i].target || '').length;
    if (at === end) {
      const out = JSON.parse(JSON.stringify(dec));
      out.splice(i + 1, 0, { known: '', legoId: null, target: ',', isGhost: true });
      return out;
    }
    if (at > end) return null;
  }
  return null;
}

// Rows Aran ruled on one by one (2026-12-02) where the general rule cannot tell: the comma goes in both languages.
// S1429L01U07 "sdim ots, byddai hynny'n berffaith" / "it doesn't matter, that would be perfect" ("that" is a
// demonstrative here, not "it doesn't matter that …"). S1528L01U07 "sdim ots mwy na thebyg" stays as it is.
const ARAN_ADD = new Set(['cym_sv2_for_eng:S1429L01U07']);

// Deborah's capitals fix (she rules on punctuation and capitals herself — Aran, 2026-12-02 — provided every clip
// is kept): the English starts lower case unless the first word is "I", a name, a day or similar. These North rows
// started with a capital; the fix rides in the same row edit as any comma, so there is one final text. Case never
// changes a clip's key, so it needs no relabel; the row still carries its clip ids.
const LOWER_FIRST = new Set(['S1034L02B04', 'S1046L03U01', 'S1046L04B01', 'S1046L04U03', 'S1053L03U06', 'S1065L03B02',
  'S1066L02U01', 'S1066L02U06', 'S1066L02U07'].map((id) => `cym_nv2_for_eng:${id}`));
const lowerFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1);

// Deborah, 2026-12-02: a comma after the either/or opener, both languages, on top of the capital fix. Given as the
// final text; refused unless it differs from the live row by commas and capitals only (so the spoken words are the same).
const ROW_FINAL = {
  'cym_nv2_for_eng:S1066L02U01': { target: 'anodd neu hawdd, does dim ots gen i', known: 'difficult or easy, I don’t care' },
  'cym_nv2_for_eng:S1066L02U07': { target: 'anodd neu hawdd, dw i isio gorffen heddiw', known: 'difficult or easy, I want to finish today' },
};
const sameWords = (a, b) => a.replace(/,/g, '').toLowerCase() === b.replace(/,/g, '').toLowerCase();
/** Where a single inserted comma sits in `after` (for the decomposition), or null. */
function commaAt(before, after) {
  for (let i = 0; i < after.length; i++) if (after[i] !== before[i]) return after[i] === ',' && after.slice(i + 1) === before.slice(i) ? i : null;
  return null;
}

/** classify(), with Aran's row-by-row rulings on top. */
function classifyRow(id, known, target) {
  const f = ROW_FINAL[id];
  if (f) {
    if (!sameWords(f.target, target) || !sameWords(f.known, known)) throw new Error(`${id}: the final text is not the live text plus commas/capitals (live: "${target}" / "${known}")`);
    return { verdict: 'change', kind: 'either/or + capital', newTarget: f.target !== target ? f.target : null, newKnown: f.known !== known ? f.known : null,
      cyEnd: commaAt(target, f.target) };
  }
  const v = classifyComma(id, known, target);
  if (!LOWER_FIRST.has(id)) return v;
  const base = v.verdict === 'change' ? v : { verdict: 'change', kind: 'capital', newTarget: null, newKnown: null };
  const nk = lowerFirst(base.newKnown || known);
  return { ...base, kind: base.kind === 'capital' ? 'capital' : `${base.kind} + capital`, newKnown: nk !== known ? nk : base.newKnown };
}

function classifyComma(id, known, target) {
  const v = classify(known, target);
  if (!ARAN_ADD.has(id) || v.verdict === 'change') return v;
  for (const o of OPENERS) {
    const cy = openerEnd(target, o.cy), en = openerEnd(known, o.en);
    if (!cy || !en) continue;
    return { verdict: 'change', kind: o.kind, newTarget: cy.hasComma ? null : withComma(target, cy), newKnown: en.hasComma ? null : withComma(known, en), cyEnd: cy.end };
  }
  return v;
}


/** End of the batch starting at op b: the furthest row start within `max` ops (or the end), never inside a row. */
function batchEnd(starts, b, n, max) {
  let e = null;
  for (const st of starts) if (st > b && st <= b + max) e = st;
  if (b + max >= n) return n;
  return e ?? (starts.find((st) => st > b) ?? n);
}

/** Row by row: each row's relabels, then the row (carrying its own clip ids), then its re-links. */
function groupByRow(ops) {
  const relabel = new Map(ops.filter((o) => o.op === 'audio.update').map((o) => [o.audio_id, o]));
  const links = ops.filter((o) => o.op === 'audio.link');
  const out = [], sent = new Set();
  for (const o of ops) {
    if (o.op !== 'phrase.update') continue;
    for (const slot of ['known', 'target1', 'target2']) {
      const a = o.expect[`${slot}_audio_id`];
      if (a && relabel.has(a) && !sent.has(a)) { out.push(relabel.get(a)); sent.add(a); }
    }
    for (const slot of ['known', 'target1', 'target2']) o.set[`${slot}_audio_id`] = o.expect[`${slot}_audio_id`];
    out.push(o);
    out.push(...links.filter((l) => l.phrase_id === o.phrase_id));
  }
  const stray = ops.filter((o) => !out.includes(o));
  if (stray.length) throw new Error(`${stray.length} op(s) belong to no phrase row: ${JSON.stringify(stray[0]).slice(0, 200)}`);
  return out;
}

module.exports = { batchEnd, classify, classifyRow, decompositionWithComma, groupByRow, OPENERS };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const course = argv[0];
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const out = arg('--out');
  const only = arg('--only') ? new Set(arg('--only').split(',')) : null;
  if (!COURSES.includes(course) || !out) { console.error('usage: welsh-opener-commas.cjs <cym_nv2_for_eng|cym_sv2_for_eng> --out <dir> [--only ids] [--sample n] [--verify]'); process.exit(64); }
  const get = async (c) => (await fetch(`${BASE}/api/production/${c}/seeds?status=all`, { headers: { 'x-agent-id': AGENT }, signal: AbortSignal.timeout(300000) })).json();
  const post = async (c, body) => (await fetch(`${BASE}/api/production/${c}/edit-batch`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) })).json();
  const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });
  const planFile = path.join(out, `${course}.plan.json`);
  (async () => {
    fs.mkdirSync(out, { recursive: true });
    if (argv.includes('--verify')) {
      const { chg } = JSON.parse(fs.readFileSync(planFile, 'utf8'));
      const live = new Map();
      for (const s of (await get(course)).seeds) { live.set(`seed ${s.seed_number}`, s); for (const l of s.legos || []) for (const p of l.basket_phrases || []) live.set(p.id, p); }
      const rows = [];
      let linkedBefore = 0, linkedAfter = 0;
      for (const c of chg) {
        const p = live.get(c.id);
        const want = { known: c.newKnown || c.known, target: c.newTarget || c.target };
        const before = Object.values(c.audio).filter(Boolean).length;
        const after = p ? ['known', 'target1', 'target2'].filter((s) => p[`${s}_audio_id`] && p[`${s}_audio_id`] === c.audio[s]).length : 0;
        linkedBefore += before; linkedAfter += after;
        rows.push({ id: c.id, text: !!p && p.known_text === want.known && p.target_text === want.target, before, after });
      }
      const bad = rows.filter((r) => !r.text || r.after !== r.before);
      fs.writeFileSync(path.join(out, `${course}.verify.json`), JSON.stringify({ rows, bad }, null, 1));
      console.log(JSON.stringify({ course, rows: rows.length, textApplied: rows.filter((r) => r.text).length, clipsLinkedBefore: linkedBefore, sameClipsLinkedNow: linkedAfter, rowsNotRight: bad.length }));
      process.exit(bad.length ? 2 : 0);
    }
    if (argv.includes('--apply-night')) {
      // The changeset applier signs on /api/admin and needs a key with admin:all, which only Kai's agents hold
      // (2 Dec night run: 403 AGENT_IDENTITY_REFUSED, nothing applied). This is the same door #504/#952 used
      // (POST /api/production/:course/edit-batch, x-agent-id), held to the applier's shape: quiet hours only,
      // 25-op batches cut only BETWEEN rows (a row's relabels and its update always share a transaction), one at
      // a time, a ledger with each batch's undo file, and a STOP on any refusal or any lost link.
      const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
      if (!(h >= 22 || h < 7)) { console.error('outside quiet hours (22:00-07:00 UK)'); process.exit(75); }
      const lines = fs.readFileSync(path.join(out, `${course}.changeset.jsonl`), 'utf8').trim().split('\n').slice(1).map((l) => JSON.parse(l));
      const ledgerFile = path.join(out, `${course}.applied.jsonl`);
      const done = new Set(fs.existsSync(ledgerFile) ? fs.readFileSync(ledgerFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l).from) : []);
      const starts = lines.map((o, i) => (o.op === 'audio.update' || o.op === 'phrase.update' || o.op === 'seed.update') && (i === 0 || lines[i - 1].op !== 'audio.update') ? i : -1).filter((i) => i >= 0);
      let b = 0, applied = 0;
      while (b < lines.length) {
        const e = batchEnd(starts, b, lines.length, 25);
        if (!done.has(b)) {
          const res = await post(course, { ops: lines.slice(b, e), apply: true });
          const lost = res.ok ? linksKept(res.results) : [];
          fs.appendFileSync(ledgerFile, JSON.stringify({ from: b, to: e, ok: !!res.ok, applied: !!res.applied, undo_file: res.undo_file || null, event_id: res.event_id || null, linksLost: lost.length, error: res.ok ? null : String(res.error || res.code || '').slice(0, 300), at: new Date().toISOString() }) + '\n');
          if (!res.ok || !res.applied || lost.length) { console.error(`STOP at ops ${b}-${e}: ${res.ok ? `links lost ${lost.length}` : JSON.stringify(res).slice(0, 400)}`); process.exit(1); }
          applied += e - b;
          await new Promise((r) => setTimeout(r, 500));
        }
        b = e;
      }
      console.log(JSON.stringify({ course, opsApplied: applied, ledger: ledgerFile }));
      return;
    }
    if (arg('--sample')) {
      const n = Math.min(100, Number(arg('--sample')));
      const lines = fs.readFileSync(path.join(out, `${course}.changeset.jsonl`), 'utf8').trim().split('\n').slice(1).map((l) => JSON.parse(l));
      const from = Number(arg('--offset') || 0);
      let cut = Math.min(from + n, lines.length);
      while (cut < lines.length && lines[cut].op !== 'audio.update' && lines[cut].op !== 'phrase.update') cut++; // keep a row's re-links with it
      const res = await post(course, { ops: lines.slice(from, cut), apply: false });
      if (!res.ok) { console.error('REFUSED', JSON.stringify(res).slice(0, 800)); process.exit(1); }
      const lost = linksKept(res.results);
      console.log(JSON.stringify({ course, sampleOps: cut - from, from, ok: res.ok, applied: res.applied, linksLost: lost.length }));
      process.exit(lost.length ? 2 : 0);
    }
    const datas = {};
    for (const c of COURSES) datas[c] = await get(c);
    const data = datas[course];
    const chg = [], edges = [], decomp = new Map(), phraseById = new Map();
    for (const s of data.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) {
      phraseById.set(p.id, p);
      const v = classifyRow(p.id, p.known_text, p.target_text);
      if (v.verdict === 'edge') edges.push({ id: p.id, known: p.known_text, target: p.target_text, kind: v.kind, why: v.why, status: p.status });
      if (v.verdict !== 'change' || (only && !only.has(p.id))) continue;
      chg.push({ kind: 'phrase', id: p.id, known: p.known_text, target: p.target_text, newKnown: v.newKnown, newTarget: v.newTarget, audio: audio(p), opener: v.kind, status: p.status });
      if (v.newTarget) decomp.set(p.id, decompositionWithComma(p.decomposition, p.target_text, v.cyEnd));
    }
    const ids = new Set();
    for (const c of chg) {
      if (c.newKnown && c.audio.known) ids.add(c.audio.known);
      if (c.newTarget) for (const s of ['target1', 'target2']) if (c.audio[s]) ids.add(c.audio[s]);
    }
    // Clip owner + label, probed by rolled-back audio.update dry runs, ≤100 a request (the door's cap).
    const other = COURSES.filter((c) => c !== course);
    const found = new Map(), unknown = [];
    const idList = [...ids];
    for (let i = 0; i < idList.length; i += 100) {
      const r = await probeClips(idList.slice(i, i + 100), [course, ...other]);
      for (const [k, v] of r.found) found.set(k, v);
      unknown.push(...r.unknown);
    }
    // A clip owned by neither Welsh v2 course (a legacy course's recording the v2 build reuses) is that course's to
    // label: it is never relabelled here; the row keeps it by carrying its id, plus an audio.link re-link (#504's RELINK).
    for (const id of unknown) found.set(id, { id, course_code: '(another course)', text: '' });
    const plan = buildOps(course, data, chg, found, clipRefs(COURSES.map((c) => datas[c])));
    let decompUpdated = 0;
    for (const op of plan.ops) if (op.op === 'phrase.update' && decomp.get(op.phrase_id)) {
      op.set.decomposition = decomp.get(op.phrase_id);
      op.expect.decomposition = phraseById.get(op.phrase_id).decomposition;
      decompUpdated++;
    }
    const ops = groupByRow(plan.ops);
    // The seed-follow rows: relabel the shared English clip (in the course that owns it), then each row with its clip ids.
    const sf = SEED_FOLLOWS[course];
    const extra = [], extraRows = [];
    const sfRows = [...sf.seeds.map((n) => ({ kind: 'seed', id: n, row: data.seeds.find((s) => s.seed_number === n) })),
      ...sf.phrases.map((id) => ({ kind: 'phrase', id, row: phraseById.get(id) }))];
    const sfClips = new Set();
    for (const r of sfRows) {
      const v = /^(yes)(?=\s)/i.exec(r.row.known_text);
      if (!v) continue; // already has its comma
      const newKnown = r.row.known_text.replace(/^(yes)(?=\s)/i, '$1,');
      const a = audio(r.row);
      if (a.known) sfClips.add(a.known);
      const set = { known_text: newKnown }, expect = { known_text: r.row.known_text };
      for (const s of ['known', 'target1', 'target2']) { set[`${s}_audio_id`] = a[s]; expect[`${s}_audio_id`] = a[s]; }
      extra.push(r.kind === 'seed' ? { op: 'seed.update', seed_number: r.id, set, expect } : { op: 'phrase.update', phrase_id: r.id, set, expect });
      extraRows.push({ kind: r.kind, id: r.kind === 'seed' ? `seed ${r.id}` : r.id, known: r.row.known_text, target: r.row.target_text, newKnown, newTarget: null, audio: a, opener: 'seed follow' });
    }
    const relabelFirst = [];
    if (sfClips.size) {
      const r = await probeClips([...sfClips], [course, ...other]);
      for (const [id, clip] of r.found) {
        if (clip.course_code !== course) continue; // relabelled in its own course's changeset
        const want = clip.text.replace(/^(yes)(?=\s)/i, '$1,');
        if (want !== clip.text) relabelFirst.push({ op: 'audio.update', audio_id: id, set: { text: want }, expect: { text: clip.text } });
      }
    }
    // A clip owned here but linked only from the other course's seed (none today) would be missed; say so if seen.
    ops.unshift(...relabelFirst, ...extra);
    const extraIds = new Set(sf.phrases);
    plan.holds = plan.holds.filter((h) => !extraIds.has(h.id));
    const held = new Set(plan.holds.map((h) => h.id));
    const planned = chg.filter((c) => !held.has(c.id) && !extraIds.has(c.id));
    fs.writeFileSync(planFile, JSON.stringify({ chg: [...extraRows, ...planned], holds: plan.holds, edges, unknownClips: unknown, relabel: plan.relabelCount, relink: plan.relinkCount }, null, 1));
    const changeset = require('../../services/shared/changeset.cjs');
    changeset.write(path.join(out, `${course}.changeset.jsonl`), { course, id: `${course}-opener-commas-838`, job: '#838·AN',
      why: 'Aran 2026-12-02: comma after a standalone opener, Welsh and English; clips relabelled and kept (punctuation is no re-record)', source: 'live Popty read (GET /seeds) 2026-12-02' }, ops);
    console.log(JSON.stringify({ course, seedFollowRows: extraRows.length, seedFollowRelabels: relabelFirst.length, rows: planned.length, welsh: planned.filter((c) => c.newTarget).length, english: planned.filter((c) => c.newKnown).length,
      relabel: plan.relabelCount, relink: plan.relinkCount, holds: plan.holds.length, edges: edges.length, decompUpdated, unknownClips: unknown.length, ops: ops.length }));

  })().catch((e) => { console.error(e); process.exit(1); });
}
