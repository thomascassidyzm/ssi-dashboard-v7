<template>
  <!--
    TAKE REVIEW (cs #445, Kai 1 Dec 2026 for Auke, fry_for_eng): play your own takes quickly,
    suspects first, and flag the bad ones. A flag puts the line back on your booth to read again;
    the old take keeps playing for learners until the new one is saved. Server: take-review.cjs.
  -->
  <div class="tr">
    <header class="tr-head">
      <h1>Review your takes</h1>
      <p v-if="list" class="tr-sub">
        {{ list.total }} takes · {{ list.suspects }} the machine thinks are worth a listen · {{ flaggedCount }} flagged for redo
      </p>
      <p class="tr-help">
        Tap ▶ to hear a take. If it is wrong, tap <b>Flag for redo</b>: the line goes back on your
        recording page to read again, and the old take keeps playing until your new one is saved.
        The machine only measures length, silence and loudness — it cannot hear a wrong word. Your ear can.
      </p>
      <nav class="tr-tabs">
        <button v-for="t in tabs" :key="t.key" :class="{ on: tab === t.key }" @click="setTab(t.key)">{{ t.label }} ({{ t.count }})</button>
      </nav>
      <label class="tr-auto"><input type="checkbox" v-model="autoplay"> Play each take as I move to it</label>
    </header>

    <p v-if="error" class="tr-error">{{ error }}</p>
    <p v-else-if="!list" class="tr-loading">Loading your takes…</p>
    <p v-else-if="!shown.length" class="tr-loading">Nothing in this list.</p>

    <section v-if="current" class="tr-card" :class="{ flagged: !!current.flagged }">
      <div class="tr-pos">{{ index + 1 }} / {{ shown.length }}<span v-if="current.seed"> · seed {{ current.seed }}</span></div>
      <div class="tr-text">{{ current.text }}</div>
      <div v-if="current.suspect" class="tr-why">Why it is here: {{ current.suspect.reason }}</div>
      <div v-if="current.otherWant" class="tr-why">Someone has already asked for this one to be read again.</div>
      <audio ref="player" :src="clipSrc(current)" preload="auto" @ended="playing = false" @pause="playing = false" @play="playing = true"></audio>
      <div class="tr-buttons">
        <button class="tr-btn" :disabled="index === 0" @click="move(-1)">◀ Back</button>
        <button class="tr-btn tr-play" @click="togglePlay">{{ playing ? '■ Stop' : '▶ Play' }}</button>
        <button class="tr-btn" :disabled="index >= shown.length - 1" @click="move(1)">Next ▶</button>
      </div>
      <button class="tr-btn tr-flag" :class="{ on: !!current.flagged }" :disabled="busy || current.otherWant" @click="toggleFlag(current)">
        {{ current.flagged ? '✓ Flagged for redo — tap to undo' : 'Flag for redo' }}
      </button>
      <button v-if="!current.flagged" class="tr-btn tr-flagnext" :disabled="busy || current.otherWant" @click="flagAndNext">Flag and next ▶</button>
      <p v-if="flagError" class="tr-error">{{ flagError }}</p>
    </section>

    <ol v-if="shown.length" class="tr-list">
      <li v-for="(it, i) in windowed" :key="it.audioId" :class="{ cur: it.i === index, flagged: !!it.item.flagged }" @click="jump(it.i)">
        <span class="tr-n">{{ it.i + 1 }}</span>
        <span class="tr-t">{{ it.item.text }}</span>
        <span v-if="it.item.suspect" class="tr-s">{{ it.item.suspect.reason }}</span>
        <span v-if="it.item.flagged" class="tr-f">redo</span>
      </li>
    </ol>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { recordingUrl, withBoothKey, ensureBoothKey } from '@/services/recordingApi'

const route = useRoute()
const voiceId = computed(() => String(route.params.voiceId || ''))
const course = computed(() => String(route.query.course || 'fry_for_eng'))
const list = ref(null)
const error = ref('')
const flagError = ref('')
const busy = ref(false)
const tab = ref('suspects')
const index = ref(0)
const playing = ref(false)
const player = ref(null)
const autoplay = ref(true)
const posKey = computed(() => `popty.takeReview.${voiceId.value}.${course.value}`)

const api = (path) => withBoothKey(recordingUrl(`/api/recording/voice/${encodeURIComponent(voiceId.value)}${path}`), voiceId.value)
const clipSrc = (it) => api(`/review/clip/${encodeURIComponent(it.audioId)}`)

const items = computed(() => (list.value ? list.value.items : []))
const flaggedCount = computed(() => items.value.filter((i) => i.flagged).length)
const tabs = computed(() => [
  { key: 'suspects', label: 'Worth a listen', count: items.value.filter((i) => i.suspect).length },
  { key: 'all', label: 'All takes', count: items.value.length },
  { key: 'flagged', label: 'Flagged', count: flaggedCount.value },
])
const shown = computed(() => {
  if (tab.value === 'suspects') return items.value.filter((i) => i.suspect)
  if (tab.value === 'flagged') return items.value.filter((i) => i.flagged)
  return items.value
})
const current = computed(() => shown.value[index.value] || null)
// The list under the card shows a window round the current take, so 7,000 rows never render at once.
const windowed = computed(() => {
  const lo = Math.max(0, index.value - 5)
  return shown.value.slice(lo, lo + 40).map((item, k) => ({ item, i: lo + k, audioId: item.audioId }))
})

function savePos() {
  try { localStorage.setItem(posKey.value, JSON.stringify({ tab: tab.value, audioId: current.value && current.value.audioId })) } catch { /* private mode */ }
}
function setTab(t) { tab.value = t; index.value = 0; savePos() }
function jump(i) { index.value = i; savePos(); afterMove() }
function move(d) { const n = index.value + d; if (n < 0 || n >= shown.value.length) return; index.value = n; savePos(); afterMove() }
async function afterMove() {
  flagError.value = ''
  await nextTick()
  if (player.value) {
    player.value.load()
    if (autoplay.value) player.value.play().catch(() => {})
  }
}
function togglePlay() {
  const p = player.value
  if (!p) return
  if (!p.paused) { p.pause(); return }
  p.currentTime = 0
  p.play().catch((e) => { flagError.value = `Could not play: ${e.message}` })
}

async function toggleFlag(it) {
  busy.value = true
  flagError.value = ''
  try {
    const want = !it.flagged
    const res = await fetch(api('/review/flag'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioId: it.audioId, flag: want }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok || !body.ok) throw new Error(body.message || body.error || `HTTP ${res.status}`)
    it.flagged = body.flagged ? (it.flagged || { fromReview: true, at: new Date().toISOString() }) : null
    return true
  } catch (e) {
    flagError.value = `Not saved: ${e.message}`
    return false
  } finally {
    busy.value = false
  }
}
async function flagAndNext() {
  const it = current.value
  if (it && await toggleFlag(it) && tab.value !== 'flagged') move(1)
}

async function load() {
  error.value = ''
  try {
    // Signed in with no key on this device: fetch it first, so the take clips (<audio src>) carry it.
    await ensureBoothKey(voiceId.value)
    const res = await fetch(api(`/review?course=${encodeURIComponent(course.value)}`))
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
    list.value = body
    let saved = null
    try { saved = JSON.parse(localStorage.getItem(posKey.value) || 'null') } catch { saved = null }
    if (saved && saved.tab) tab.value = saved.tab
    else if (!body.suspects) tab.value = 'all'
    const at = saved && saved.audioId ? shown.value.findIndex((i) => i.audioId === saved.audioId) : -1
    index.value = at >= 0 ? at : 0
  } catch (e) {
    error.value = `Could not load your takes: ${e.message}. Open this page from your own recording link.`
  }
}

watch(course, load)
onMounted(load)
</script>

<style scoped>
.tr { max-width: 640px; margin: 0 auto; padding: 12px 14px 80px; font-family: system-ui, sans-serif; color: #1d1d1f; background: #fff; min-height: 100vh; }
.tr-head h1 { font-size: 1.4rem; margin: 4px 0; }
.tr-sub { margin: 2px 0 8px; color: #555; }
.tr-help { font-size: 0.92rem; color: #444; background: #f4f4f6; padding: 8px 10px; border-radius: 8px; }
.tr-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin: 10px 0 6px; }
.tr-tabs button { border: 1px solid #ccc; background: #fff; border-radius: 16px; padding: 6px 12px; font-size: 0.9rem; }
.tr-tabs button.on { background: #1d1d1f; color: #fff; border-color: #1d1d1f; }
.tr-auto { font-size: 0.9rem; color: #444; }
.tr-card { margin-top: 12px; border: 2px solid #ddd; border-radius: 12px; padding: 14px; background: #fff; }
.tr-card.flagged { border-color: #c0392b; background: #fdf3f2; }
.tr-pos { font-size: 0.85rem; color: #666; }
.tr-text { font-size: 1.5rem; line-height: 1.3; margin: 8px 0; }
.tr-why { font-size: 0.9rem; color: #8a5a00; margin-bottom: 6px; }
.tr-buttons { display: flex; gap: 8px; margin: 10px 0; }
.tr-btn { flex: 1; font-size: 1.05rem; padding: 14px 8px; border-radius: 10px; border: 1px solid #bbb; background: #fff; color: #1d1d1f; }
.tr-btn:disabled { opacity: 0.4; }
.tr-play { flex: 1.4; background: #1d6fd6; color: #fff; border-color: #1d6fd6; }
.tr-flag { width: 100%; margin-top: 4px; border-color: #c0392b; color: #c0392b; }
.tr-flag.on { background: #c0392b; color: #fff; }
.tr-flagnext { width: 100%; margin-top: 8px; }
.tr-error { color: #c0392b; }
.tr-loading { color: #666; margin-top: 16px; }
.tr-list { list-style: none; padding: 0; margin: 16px 0 0; }
.tr-list li { display: flex; gap: 8px; align-items: baseline; padding: 8px 4px; border-bottom: 1px solid #eee; font-size: 0.95rem; }
.tr-list li.cur { background: #eef4fd; }
.tr-list li.flagged .tr-t { color: #c0392b; }
.tr-n { color: #999; min-width: 2.5em; }
.tr-t { flex: 1; }
.tr-s { font-size: 0.75rem; color: #8a5a00; max-width: 40%; }
.tr-f { font-size: 0.75rem; color: #fff; background: #c0392b; padding: 1px 6px; border-radius: 8px; }
</style>
