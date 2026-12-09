#!/usr/bin/env node
/**
 * voice-syllable-rate.mjs — seconds per syllable for each TARGET voice of a course
 * (cs #367, Tom 2026-12-09: "constant time per syllable per mode").
 *
 * Moved here from the learning app's tools/voice-syllable-rate/measure.mjs (cs #393,
 * r-2026-10-31: Popty is the course-production SSOT; anything that analyses course
 * audio lives in Popty). Behaviour unchanged. Its output is the committed table
 * COURSE_SYLLABLE_RATES in the learning app's packages/core/src/script/syllableRate.ts.
 * Read-only: no database code, no TTS, nothing written back.
 *
 * Reads only the PUBLIC course bundle (no database code): every phrase, LEGO
 * and seed carries target text and its target1/target2 clip ids with
 * durationMs. The bundle is the preview slice, so this is a sample of the
 * course's opening, not the whole course.
 *
 * Two durations per clip:
 *  - file: the bundle's durationMs, lead and trail silence included;
 *  - speech: the clip downloaded from /api/audio/<id> and run through ffmpeg
 *    silencedetect (-40 dB, 80 ms), first sound to last sound. Nothing is
 *    trimmed or written back; the clip is only listened to.
 *
 * Syllables: Popty's tools/lib/syllable-counters.cjs, the verbatim twin of the
 * learning app's core counter (packages/core/src/text/syllables.ts), with
 * the text NFD-folded first so Welsh ŵ/ŷ/â and French/Italian accents reach the
 * vowel set even where the registry lists only the bare letter. Chinese has no
 * registered counter; here it is one per hanzi, or one per vowel run when the
 * bundle carries pinyin (it does). Neither change is
 * made to the registry, which drives the Easy-mode syllable cap.
 *
 * Usage: node tools/audio/voice-syllable-rate.mjs <course> [...] [--speech N] [--out file.json]
 *   --speech N   measure speech-only duration on up to N clips per slot (default 120, 0 = off)
 */
import syllableCounters from '../lib/syllable-counters.cjs'
import { execFileSync, spawnSync } from 'node:child_process'
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { countSyllables } = syllableCounters

const HOST = process.env.SSI_HOST || 'https://staging.saysomethingin.app'
const args = process.argv.slice(2)
const flag = (name, dflt) => { const i = args.indexOf(name); if (i < 0) return dflt; const v = args[i + 1]; args.splice(i, 2); return v }
const speechN = Number(flag('--speech', '120'))
const outFile = flag('--out', null)
const courses = args

export function syllablesFor(text, lang) {
  const t = String(text || '')
  const folded = t.normalize('NFD').replace(/\p{M}/gu, '')
  if (lang === 'zho') {
    const han = (t.match(/\p{Script=Han}/gu) || []).length
    if (han) return han
    // pinyin: one vowel run per syllable (shuō, xiǎng, Zhōng-wén); er/r-coda ride the run
    return (folded.toLowerCase().match(/[aeiouv]+/g) || []).length
  }
  const foldedText = folded
  return countSyllables(foldedText, lang)
}

const langOf = (course) => course.split('_for_')[0].replace(/(v2)$/, '').split('_')[0]
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null }
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null }
const r3 = (x) => x == null ? null : Math.round(x * 1000) / 1000

function speechSpan(id, dir) {
  const f = join(dir, id + '.mp3')
  try {
    execFileSync('curl', ['-sL', '-m', '30', '-o', f, `${HOST}/api/audio/${id}`])
    const log = silenceLog(f)
    const total = Number((log.match(/Duration: (\d+):(\d+):([\d.]+)/) || []).slice(1).reduce((a, v, i) => a + Number(v) * [3600, 60, 1][i], 0))
    const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]))
    const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]))
    let lead = 0, trail = 0
    if (starts.length && starts[0] <= 0.01 && ends.length) lead = ends[0]
    if (starts.length && starts.length > ends.length) trail = total - starts[starts.length - 1]
    else if (starts.length && ends.length && Math.abs(ends[ends.length - 1] - total) < 0.03) trail = total - starts[starts.length - 1]
    return { fileMs: total * 1000, speechMs: Math.max(0, (total - lead - trail) * 1000), leadMs: lead * 1000, trailMs: trail * 1000 }
  } catch { return null } finally { rmSync(f, { force: true }) }
}

function silenceLog(f) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'silencedetect=noise=-40dB:d=0.08', '-f', 'null', '-'], { encoding: 'utf8' })
  return String(r.stderr || '')
}

async function measure(course) {
  const res = await fetch(`${HOST}/api/courses/${course}/bundle`)
  if (!res.ok) throw new Error(`${course}: bundle ${res.status}`)
  const b = await res.json()
  const lang = langOf(course)
  const voiceOf = (slot) => b.voicePace?.roles?.[slot]?.primary?.voiceId ?? null
  const mix = (slot) => { const r = b.voicePace?.roles?.[slot]; return r ? Math.round(1000 * (r.primary?.clips ?? 0) / (r.totalClips || 1)) / 1000 : null }
  const items = []
  for (const l of b.legos || []) items.push({ text: l.targetText, audio: l.ephemeralAudio })
  for (const p of b.phrases || []) items.push({ text: p.targetText, audio: p.audio })
  for (const s of b.seeds || []) items.push({ text: s.targetText, audio: s.audio })
  const seen = new Set()
  const rows = { target1: [], target2: [] }
  for (const it of items) {
    const syl = syllablesFor(it.text, lang)
    if (!syl) continue
    for (const slot of ['target1', 'target2']) {
      const a = it.audio?.[slot]
      if (!a?.id || !a.durationMs || seen.has(a.id)) continue
      seen.add(a.id)
      rows[slot].push({ id: a.id, text: it.text, syl, fileMs: a.durationMs })
    }
  }
  const dir = mkdtempSync(join(process.env.CS_SCRATCH || tmpdir(), 'vsr-'))
  const out = { course, lang, preview: !!b.previewOnly, slots: {} }
  for (const slot of ['target1', 'target2']) {
    const r = rows[slot]
    // speech-only on an even spread of clips (every k-th), so short and long both appear
    const step = speechN > 0 ? Math.max(1, Math.floor(r.length / speechN)) : Infinity
    for (let i = 0; i < r.length && speechN > 0; i += step) {
      const s = speechSpan(r[i].id, dir)
      if (s) Object.assign(r[i], { speechMs: s.speechMs, leadMs: s.leadMs, trailMs: s.trailMs })
    }
    const perFile = r.map((x) => x.fileMs / 1000 / x.syl)
    const sp = r.filter((x) => x.speechMs > 0)
    const perSpeech = sp.map((x) => x.speechMs / 1000 / x.syl)
    // pooled: total speech seconds / total syllables (long phrases weigh more, short LEGOs less)
    const pooled = sp.length ? sp.reduce((a, x) => a + x.speechMs, 0) / 1000 / sp.reduce((a, x) => a + x.syl, 0) : null
    const long = sp.filter((x) => x.syl >= 6)
    const pooledLong = long.length ? long.reduce((a, x) => a + x.speechMs, 0) / 1000 / long.reduce((a, x) => a + x.syl, 0) : null
    out.slots[slot] = {
      voice: voiceOf(slot), voiceShare: mix(slot), clips: r.length, speechClips: sp.length,
      fileSPerSyl: { median: r3(median(perFile)), p10: r3(pct(perFile, 0.1)), p90: r3(pct(perFile, 0.9)) },
      speechSPerSyl: { median: r3(median(perSpeech)), p10: r3(pct(perSpeech, 0.1)), p90: r3(pct(perSpeech, 0.9)), pooled: r3(pooled), pooled6plus: r3(pooledLong) },
      silenceMs: { leadMedian: Math.round(median(sp.map((x) => x.leadMs)) ?? 0), trailMedian: Math.round(median(sp.map((x) => x.trailMs)) ?? 0) },
      examples: [...r].sort((a, b) => b.syl - a.syl).slice(0, 3).map((x) => ({ id: x.id, text: x.text, syl: x.syl, fileMs: x.fileMs, speechMs: x.speechMs ? Math.round(x.speechMs) : null })),
      _rows: r,
    }
  }
  rmSync(dir, { recursive: true, force: true })
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = []
  for (const c of courses) {
    const m = await measure(c)
    all.push(m)
    const s = m.slots
    console.log(c, ['target1', 'target2'].map((k) => `${k} ${s[k].voice} n=${s[k].clips}/${s[k].speechClips} file ${s[k].fileSPerSyl.median} speech ${s[k].speechSPerSyl.median} pooled ${s[k].speechSPerSyl.pooled} pooled6+ ${s[k].speechSPerSyl.pooled6plus} lead/trail ${s[k].silenceMs.leadMedian}/${s[k].silenceMs.trailMedian}`).join(' | '))
  }
  if (outFile) writeFileSync(outFile, JSON.stringify(all, null, 1))
}
