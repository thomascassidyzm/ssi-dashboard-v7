#!/usr/bin/env node
// ara_eg_for_eng second pass (cs #751, plan d/39e905a4, Kai YES 9 Dec): turns the held F6 rows into a
// reorder changeset against a live copy taken from Popty's GET /api/production/ara_eg_for_eng/seeds.
// Reads only that file (no database). Every row whose live shape differs from the plan is HELD, never forced.
// Usage: node tools/course-optimization/ara-eg-pass2-751.cjs <live.json> <outDir>
'use strict'
const fs = require('fs'), path = require('path')
const cs = require('../../services/shared/changeset.cjs')
const [liveFile, outDir] = process.argv.slice(2)
const ROOT = path.join(__dirname, '..', '..')
const held = require(path.join(ROOT, 'ops/ara-eg-fix-518/held-a.json'))
const live = JSON.parse(fs.readFileSync(liveFile, 'utf8'))
const normK = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()
const normT = (s) => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[؟?.,!،]/g, '').replace(/\s+/g, ' ').trim()
const legos = []
for (const s of live.seeds) for (const l of s.legos || []) legos.push(l)
const sorted = (l) => [...(l.basket_phrases || [])].filter((p) => p.phrase_role !== 'component').sort((a, b) => a.position - b.position)
// Stable partition: every BUILD before every USE, reusing the basket's own sorted position values.
function reorder(l) {
  const ps = sorted(l), slots = ps.map((p) => p.position)
  const want = [...ps.filter((p) => p.phrase_role === 'build'), ...ps.filter((p) => p.phrase_role !== 'build')]
  const moves = []
  want.forEach((p, i) => { if (p.position !== slots[i]) moves.push({ p, to: slots[i] }) })
  return moves
}
function late(l) {
  const ps = sorted(l), fu = ps.findIndex((p) => p.phrase_role === 'use')
  if (fu < 0) return null
  const lb = ps.map((p) => p.phrase_role).lastIndexOf('build')
  return lb > fu ? { firstUse: ps[fu].position, lastBuild: ps[lb].position } : null
}
const out = { applied: [], held: [] }
const step1 = [], step2 = []
for (const h of held.filter((x) => x.fam === 'F6')) {
  const m = /^(.*?) → (.*)$/.exec(h.row), n = /first USE at (\d+), last BUILD at (\d+)/.exec(h.fix)
  if (!m || !n) { out.held.push({ ...h, held: 'plan row not parsed' }); continue }
  const hits = legos.filter((l) => normK(l.known_text) === normK(m[1]) && normT(l.target_text) === normT(m[2]))
  const lateHits = hits.filter((l) => { const x = late(l); return x && x.firstUse === +n[1] && x.lastBuild === +n[2] })
  if (lateHits.length !== 1) { out.held.push({ ...h, held: `live: ${hits.length} LEGO match(es), ${lateHits.length} with the plan's first USE ${n[1]} / last BUILD ${n[2]}`, live: hits.map((l) => ({ lego: l.lego_id, late: late(l) })) }); continue }
  const l = lateHits[0], moves = reorder(l)
  for (const { p, to } of moves) {
    step1.push(cs.op('phrase.update', { phrase_id: p.id, set: { position: 1000 + to }, expect: { position: p.position, known_text: p.known_text }, fam: 'F6', line: h.line }))
    step2.push(cs.op('phrase.update', { phrase_id: p.id, set: { position: to }, expect: { position: 1000 + to }, fam: 'F6', line: h.line }))
  }
  out.applied.push({ line: h.line, lego: l.lego_id, row: h.row, moves: moves.length })
}
fs.mkdirSync(outDir, { recursive: true })
const hdr = { course: 'ara_eg_for_eng', job: '#751 (plan d/39e905a4 pass 2)', why: 'F6: every BUILD before the first USE (two-step position move)', computed_from: path.basename(liveFile), kai_go: true }
cs.write(path.join(outDir, 'a.changeset.jsonl'), hdr, [...step1, ...step2])
fs.writeFileSync(path.join(outDir, 'a-precheck.json'), JSON.stringify(out, null, 1))
console.log(`F6: ${out.applied.length} LEGOs reordered (${step1.length} moved phrases), ${out.held.length} held`)

// ---- groups c (re-cuts), d (new LEGOs), e (bracket-free glosses), g (small rows + ROMAN_STALE) ----
// Each entry carries the live value it expects; a row whose live value differs is HELD (written to c-held.json).
const PH = {}, LG = {}
for (const l of legos) { LG[l.lego_id] = l; for (const p of l.basket_phrases || []) PH[p.id.split(':')[1]] = p }
const C = 'ara_eg_for_eng:'
const ops2 = [], held2 = [], meta = { new_rows: [], changed_known: [], changed_target: [], legos: [] }
const pu = (id, set, why) => { const p = PH[id]; if (!p) return held2.push({ id, why, held: 'not live' }); ops2.push(cs.op('phrase.update', { phrase_id: C + id, set, expect: { known_text: p.known_text, target_text: p.target_text }, why })); if (set.known_text) meta.changed_known.push(id); if (set.target_text) meta.changed_target.push(id) }
const pd = (id, why) => { const p = PH[id]; if (!p) return held2.push({ id, why, held: 'not live' }); ops2.push(cs.op('phrase.delete', { phrase_id: C + id, expect: { known_text: p.known_text, target_text: p.target_text }, why })) }
const lu = (id, set, why) => { const l = LG[id]; if (!l) return held2.push({ id, why, held: 'not live' }); ops2.push(cs.op('lego.update', { lego_id: id, set, expect: { known_text: l.known_text, target_text: l.target_text }, why })); meta.legos.push(id) }
const pi = (seed, li, n, role, k, t, r, why) => {
  const id = `S${String(seed).padStart(4, '0')}L${String(li).padStart(2, '0')}${role === 'build' ? 'B' : 'U'}${String(n).padStart(2, '0')}`
  if (PH[id]) return held2.push({ id, why, held: 'id already live' })
  ops2.push(cs.op('phrase.insert', { row: { id: C + id, seed_number: seed, lego_index: li, position: n, phrase_role: role, known_text: k, target_text: t, target_text_roman: r, word_count: t.replace(/\s+/g, '').length, lego_count: 1, status: 'draft', introduce: true, lego_id: id.slice(0, 8), connected_lego_ids: [], lego_position: 'start', metadata: { format: 'build_use', source: 'ara-eg-pass2-751', job: '#751', why } } }))
  meta.new_rows.push(id)
}
// (c) re-cuts: the LEGO becomes exactly what its seed says (L26); dependants follow.
lu('S0187L01', { known_text: 'so far', target_text: 'لحد دلوقتي', target_text_roman: "li-hadd dilwa'ti" }, 'c: re-cut to the seed')
pu('S0187L01B01', { known_text: 'so far', target_text: 'لحد دلوقتي', target_text_roman: "li-hadd dilwa'ti" }, 'c: debut = LEGO')
pd('S0187L01B02', 'c: duplicate of the new debut'); pd('S0187L01U04', 'c: "until now" sense, plan delete')
pu('S0187L01B03', { known_text: 'happy so far' }, 'c'); pu('S0187L01U03', { known_text: "I've been learning so far" }, 'c'); pu('S0187L01U05', { known_text: 'everything is fine so far' }, 'c')
lu('S0491L01', { known_text: 'the way you try to help', target_text: 'الطريقة اللي بتحاول تساعد بيها', target_text_roman: "al-tarii'a illi bithaawil tisaa'id biiha" }, 'c: re-cut to the seed')
pu('S0491L01B01', { known_text: 'the way you try to help', target_text: 'الطريقة اللي بتحاول تساعد بيها', target_text_roman: "al-tarii'a illi bithaawil tisaa'id biiha" }, 'c: debut = LEGO')
for (const id of ['S0491L01B02', 'S0491L01B03', 'S0491L01U01', 'S0491L01U02', 'S0491L01U03', 'S0491L01U04', 'S0491L01U05']) pd(id, 'c: "with it" sense the seed never says')
pi(491, 1, 9, 'build', "that's the way you try to help", 'دي الطريقة اللي بتحاول تساعد بيها', "di al-tarii'a illi bithaawil tisaa'id biiha", 'c: plan NEW_B')
pi(491, 1, 10, 'use', "I don't like the way you try to help", 'أنا مش بحب الطريقة اللي بتحاول تساعد بيها', "ana mish bahibb al-tarii'a illi bithaawil tisaa'id biiha", 'c: plan NEW_U')
pi(491, 1, 11, 'use', 'he likes the way you try to help', 'هو بيحب الطريقة اللي بتحاول تساعد بيها', "huwwa biyhibb al-tarii'a illi bithaawil tisaa'id biiha", 'c: plan NEW_U')
lu('S0574L01', { known_text: 'for everyone', target_text: 'لكل واحد', target_text_roman: 'li-kull waahid' }, 'c: re-cut to the seed')
pu('S0574L01B01', { known_text: 'for everyone', target_text: 'لكل واحد', target_text_roman: 'li-kull waahid' }, 'c: debut = LEGO'); pd('S0574L01B02', 'c: duplicate of the new debut')
lu('S0591L01', { known_text: 'followed me', target_text: 'مشيت ورايا', target_text_roman: 'mishyit waraaya' }, 'c: re-cut to the seed')
pu('S0591L01B01', { known_text: 'followed me', target_text: 'مشيت ورايا', target_text_roman: 'mishyit waraaya' }, 'c: debut = LEGO')
for (const id of ['S0591L01B03', 'S0591L01U01', 'S0591L01U02', 'S0591L01U03', 'S0591L01U04', 'S0591L01U05']) pd(id, 'c: "behind me" sense the seed never says')
pi(591, 1, 9, 'use', 'she followed me again', 'هي مشيت ورايا تاني', 'hiya mishyit waraaya taani', 'c: plan NEW_U')
pi(591, 1, 10, 'use', 'maybe she followed me', 'يمكن هي مشيت ورايا', 'yimkin hiya mishyit waraaya', 'c: plan NEW_U')
// (d) new structural LEGOs at the earliest seed that says the word, built to the P10 floor (debut + 1 BUILD + 2 USE).
const NEW = [
  [45, 2, 'everything', 'كل حاجة', 'kull haaga', [['to know everything', 'أعرف كل حاجة', "a'raf kull haaga"]], [['I want to know everything', 'أنا عايز أعرف كل حاجة', "ana 'aayiz a'raf kull haaga"], ['I want to learn everything', 'أنا عايز أتعلم كل حاجة', "ana 'aayiz at'allim kull haaga"]]],
  [61, 5, 'again', 'تاني', 'taani', [['you say this again', 'تقول ده تاني', "ti'ul da taani"]], [['could you say this again?', 'ممكن تقول ده تاني؟', "mumkin ti'ul da taani?"], ['I want to speak again', 'أنا عايز أتكلم تاني', "ana 'aayiz atkallim taani"]]],
  [71, 5, 'anyone', 'حد', 'hadd', [['to let anyone hear', 'نخلي حد يسمع', "nikhalli hadd yisma'"]], [["we didn't want to let anyone hear", 'إحنا ماكناش عايزين نخلي حد يسمع', "ihna makunaash 'ayziin nikhalli hadd yisma'"], ["I don't want anyone to hear", 'أنا مش عايز حد يسمع', "ana mish 'aayiz hadd yisma'"]]],
  [533, 3, 'every', 'كل', 'kull', [['every word', 'كل كلمة', 'kull kilma']], [["she'll listen to every word", 'هي حاتسمع كل كلمة', "hiya hatisma' kull kilma"], ['I want to know every word', 'أنا عايز أعرف كل كلمة', "ana 'aayiz a'raf kull kilma"]]],
  [5, 3, 'with', 'مع', "ma'", [['speak with someone else', 'أتكلم مع حد تاني', "atkallim ma' hadd taani"]], [['I want to speak with someone else', 'أنا عايز أتكلم مع حد تاني', "ana 'aayiz atkallim ma' hadd taani"], ["I'm going to practise with someone else", 'أنا هاتمرن مع حد تاني', "ana hatmarin ma' hadd taani"]]],
  [327, 2, 'a way', 'طريقة', "tarii'a", [['she offers a way', 'تعرض طريقة', "ti'rad tarii'a"]], [['I need a way', 'أنا محتاج طريقة', "ana muhtaag tarii'a"], ['she needs a way', 'هي محتاجة طريقة', "hiya muhtaaga tarii'a"]]],
  [524, 3, 'three', 'تلات', 'talat', [['three or four', 'تلات أو أربع', "talat aw arba'"]], [['in three or four minutes', 'في تلات أو أربع دقايق', "fi talat aw arba' da'aayi'"], ["I'll call you in three minutes", 'حاتصل بيك في تلات دقايق', "hattasil biik fi talat da'aayi'"]]],
  [589, 3, "she'd seen", 'شافت', 'shaafit', [["she'd seen the bus", 'شافت الأوتوبيس', 'shaafit il-utubiis']], [["she told me she'd seen the bus", 'هي قالت لي إنها شافت الأوتوبيس', "hiya 'altili innaha shaafit il-utubiis"], ["she'd seen the bus again", 'هي شافت الأوتوبيس تاني', 'hiya shaafit il-utubiis taani']]],
]
for (const [seed, li, k, t, r, builds, uses] of NEW) {
  const sd = live.seeds.find((s) => s.seed_number === seed)
  if (!sd || (sd.legos || []).some((l) => l.lego_index === li)) { held2.push({ id: `S${seed}L${li}`, held: 'lego_index not free live' }); continue }
  ops2.push(cs.op('lego.insert', { row: { seed_number: seed, lego_index: li, known_text: k, target_text: t, target_text_roman: r, type: 'A', is_new: true, status: 'draft' }, why: 'd: new structural LEGO (Kai YES 9 Dec)' }))
  meta.legos.push(`S${String(seed).padStart(4, '0')}L${String(li).padStart(2, '0')}`)
  pi(seed, li, 1, 'build', k, t, r, 'd: debut')
  builds.forEach(([a, b, c], i) => pi(seed, li, 2 + i, 'build', a, b, c, 'd: P10 BUILD'))
  uses.forEach(([a, b, c], i) => pi(seed, li, 2 + builds.length + i, 'use', a, b, c, 'd: P10 USE'))
}
// (e) bracket-free glosses (Kai: the door refuses brackets); debut row follows the LEGO.
for (const [id, k] of [['S0642L01', 'you, madam'], ['S0642L02', 'feel, madam'], ['S0648L01', 'you said it, madam'], ['S0650L01', 'go, madam'], ['S0657L02', 'feel, you all'], ['S0267L01', 'your female friend'], ['S0136L04', 'my female friend'], ['S0284L02', 'female friend'], ['S0072L01', 'doing']]) {
  const l = LG[id]; if (!l) { held2.push({ id, held: 'not live' }); continue }
  const deb = [...l.basket_phrases].sort((a, b) => a.position - b.position)[0]
  lu(id, { known_text: k }, 'e: bracket-free gloss')
  if (deb && deb.known_text === l.known_text && deb.target_text === l.target_text) pu(deb.id.split(':')[1], { known_text: k }, 'e: debut follows the LEGO')
}
// (g) small dup/count rows settled by canon, and the two ROMAN_STALE rows.
pd('S0286L01B03', 'g: "people here" filler on LEGO "people"; S0034L02B02 is the here-LEGO build and stays')
pd('S0033L01U05', 'g: بقالك untaught until S0033L02; S0033L02U05 stays')
pd('S0073L01U02', 'g: علشان + subjunctive = "so that you help me"; S0074L01U01 has the right form')
pu('S0667L01U07', { target_text: 'يمكن ما عندكوش وقت', target_text_roman: "yimkin ma 'andukuush wa't" }, 'g: ROMAN_STALE, maybe = يمكن')
pu('S0105L01U05', { target_text: 'ده السبب ليه ماكانش عارف الإجابة', target_text_roman: "da is-sabab leeh makaansh 'aarif il-igaaba" }, 'g: ROMAN_STALE, that is why = ده السبب ليه')
cs.write(path.join(outDir, 'cdeg.changeset.jsonl'), { ...hdr, why: 'pass 2 groups c/d/e/g: re-cuts, new LEGOs, bracket-free glosses, small rows' }, ops2)
fs.writeFileSync(path.join(outDir, 'cdeg-meta.json'), JSON.stringify({ held: held2, ...meta }, null, 1))
console.log(`c/d/e/g: ${ops2.length} ops, ${held2.length} held`, JSON.stringify(held2))
