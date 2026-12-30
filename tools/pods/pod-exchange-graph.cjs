'use strict'
/**
 * pod-exchange-graph.cjs — THE ONE DEFINITION OF A POD "EXCHANGE" (cs #389·AN, 2026-12-01).
 *
 * Moved here verbatim from tools/pods/pod1-percall-recast.cjs so that three readers share it without
 * loading a CLI: the cast gate (pod-cast-gate.cjs), the k-voice planner (pod-cast-planner.cjs) and the
 * pod.cast.set edit op (services/shared/pod-edit-ops.cjs, which runs inside production Popty and must
 * not pull in a tool that parses process.argv at load). pod1-percall-recast.cjs re-exports these, so
 * every old import keeps working.
 *
 * An exchange is two DIFFERENT speaker labels on consecutive lines of one scene. In the cafe/bar/
 * restaurant scenes the customers never address each other — they each address the staff — so
 * Customer 1 followed by Customer 2 is two orders at a shared hub, not a conversation. Aran, who reads
 * the lines, disputed #129 on exactly this ground and the line text bore him out. The pairs are
 * enumerated in NON_EXCHANGE so the judgement is auditable. Keyed scene:sentence -> scene:sentence.
 *
 * cs #389·AN checked these against the 231-line script (eus_for_spa:pod-1-231, QA copy 1 Dec): all ten
 * tags still land on customer→customer turns at the same staff hub, and the odd cycle that blocks two
 * voices (Narrator — Interlocutor) is NOT one of them — it is a real three-way turn, so no new entry is
 * added; the fix is a third voice, never re-reading the script.
 */

const NON_EXCHANGE = new Set([
  // Scene 7 (cafe) — C1 finishes their order ("takeaway please"), C2 opens one.
  '7:6->7:7',
  // Scene 7 — the Barista offers a table, then the Narrator reads a word list ("Five. Ten. Fifteen. Red. Green.").
  // Nobody is answered, so one voice on both is not a character answering themselves (cs #149, 2026-12-30).
  '7:14->7:15',
  // Scene 8 (bar) — customers ordering in turn from the bartender.
  '8:4->8:5', '8:5->8:6', '8:8->8:9', '8:9->8:10', '8:14->8:15',
  // Scene 9 (restaurant) — 9:4 answers the waiter's water question, 9:5
  // re-hails him ("Excuse me"); the rest are consecutive orders to the waiter.
  '9:4->9:5', '9:9->9:10', '9:12->9:13', '9:16->9:17',
])

/** A voice id appears bare and provider-prefixed; the two legacy prefixes come off here (the gate strips more). */
const norm = (v) => String(v || '').replace(/^(xai_|azure_)/, '')

/** Turn weights restricted to genuine exchanges (drops the NON_EXCHANGE pairs). */
function buildExchangeWeights(rows, nameOf) {
  const w = new Map()
  const dropped = []
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1], cur = rows[i]
    if (prev.scene_number !== cur.scene_number) continue
    const a = nameOf(prev), b = nameOf(cur)
    if (!a || !b || a === b) continue
    const tag = `${prev.scene_number}:${prev.sentence_number}->${cur.scene_number}:${cur.sentence_number}`
    if (NON_EXCHANGE.has(tag)) { dropped.push({ tag, a, b, aText: prev.known_text, bText: cur.known_text }); continue }
    const key = a < b ? `${a}|${b}` : `${b}|${a}`
    w.set(key, (w.get(key) || 0) + 1)
  }
  return { weights: w, dropped }
}

/**
 * TWO_VOICE_ACCEPTED — same-voice exchanges a TWO-voice Pod 1 cast may carry (Tom, 2026-12-01 17:39Z, via his
 * Watson: Pod 1 stays two voices, no third voice, no extra male voice, so human-voiced courses are not disadvantaged;
 * every pod shares one script that already shipped on two voices, so the gate must not be stricter than the rule).
 * Keyed `scene|labelA|labelB` with the labels sorted; a scene-unique "Scene N <label>" matches as <label>.
 * Every entry is an exchange live Pod 1 pods ALREADY SERVE on one voice (tools/pods/pod-language-share-census.cjs on
 * the 1 Dec 03:30Z copy, by served clip voice):
 *   the odd cycle (scenes 16/17/21: Learner, Staff and Interlocutor take turns three ways, so two voices put one
 *     pair on one voice) — exactly the pairs the 231-line two-voice pods serve on one voice: 16 Learner↔Staff,
 *     17 Learner↔Staff, 17 Learner↔Interlocutor, 21 Learner↔Interlocutor (31 two-voice pod sides each, e.g. the
 *     English known side of ara/deu/fra/ita/jpn/kor/nld/por/ron _for_eng), 21 Interlocutor↔Narrator 2 (4 sides);
 *   men answer men (scenes 8/9): Bar Customer 2 ↔ Bartender / Narrator, Diner 2 ↔ Waiter / Narrator when those
 *     customers are cast as men (spa_for_eng serves all four on Thiago; eng_for_spa's own cast makes them men).
 * Deliberately NOT here: the many same-voice exchanges the old 142-line, mostly one-voice pods serve — those are a
 * one-voice cast, not a two-voice script's forced pair.
 * The gate (pod-cast-gate.cjs) accepts these only when the track uses at most two voices; anything else still fails.
 */
const TWO_VOICE_ACCEPTED = new Set([
  '16|Learner|Staff', '17|Learner|Staff', '17|Interlocutor|Learner', '21|Interlocutor|Learner', '21|Interlocutor|Narrator 2',
  '8|Bar Customer 2|Bartender', '8|Bar Customer 2|Narrator', '9|Diner 2|Waiter', '9|Diner 2|Narrator',
])
const sceneFree = (label) => String(label || '').replace(/^Scene \d+ /, '')
function isTwoVoiceAccepted(scene, a, b) {
  const [x, y] = [sceneFree(a), sceneFree(b)].sort()
  return TWO_VOICE_ACCEPTED.has(`${Number(scene)}|${x}|${y}`)
}

/** The script's NAMED characters (Kai, 1 Dec: they keep one voice for the whole pod). */
const NAMED_CHARACTERS = new Set(['Anna', 'James', 'Sarah'])

module.exports = { NON_EXCHANGE, buildExchangeWeights, norm, TWO_VOICE_ACCEPTED, isTwoVoiceAccepted, NAMED_CHARACTERS }
