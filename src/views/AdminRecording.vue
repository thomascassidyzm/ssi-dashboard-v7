<template>
  <div class="admin-recording">
    <h1>Human recording</h1>
    <p class="lede">Which languages we record with people instead of TTS, how far each one has got, and the link to send the recordist.</p>

    <!-- The lines speakers flagged while recording (cs #948). -->
    <router-link class="problems-btn" to="/admin/recording/problems" data-test="problems-link">Problems flagged in the booth</router-link>

    <BoothArtistsOverview />

    <BoothPrivateLinks :voices="linkVoices" @links="privateKeys = $event" />

    <h2>Resemble Enhance</h2>
    <p v-if="enhancementError" class="ar-error">{{ enhancementError }}</p>
    <p class="lede">Resemble Enhance processes the isolated phrase before mastering. Quieter results keep the original; gapped phrase sets retain their existing processing. Phone recordists default to on; an explicit enhancement choice is kept when the device changes. Changes apply to new takes. Open a voice's latest takes to hear each one processed and raw.</p>
    <button class="copy-btn" :disabled="backlogBusy" @click="planBacklog">Queue unenhanced takes for the nightly run</button>
    <button class="copy-btn" :disabled="backlogBusy" @click="loadBacklog">Refresh enhancement progress</button>
    <p v-if="backlog" role="status">{{ backlog.done }} done · {{ backlog.held }} held · {{ backlog.left }} left<span v-if="backlog.paused"> — {{ backlog.paused }}</span></p>
    <div v-if="loading" class="ar-spinner"></div>
    <p v-else-if="error" class="ar-error">{{ error }}</p>

    <ul v-else class="lang-list">
      <li v-for="row in rows" :key="row.language" class="lang">
        <div class="lang-head">
          <div class="lang-name">
            <span class="lang-title">{{ row.languageName || row.language }}</span>
            <span class="lang-code">{{ row.language }}</span>
          </div>
          <label class="human-toggle" :class="{ saving: saving === row.language }">
            <input
              type="checkbox"
              :checked="row.humanOnly"
              :disabled="saving === row.language"
              @change="toggle(row, $event.target.checked)"
            />
            <span>Record with people</span>
          </label>
        </div>

        <!-- Coverage: the whole language, split by the two voices that carry it -->
        <div class="bar" :title="`${taken(row)} of ${row.total} recorded`">
          <div
            v-for="(v, i) in row.voices || []"
            :key="v.voiceId"
            class="bar-seg"
            :class="`seg-${i % 2}`"
            :style="{ width: pct(taken(v), row.total) }"
          ></div>
        </div>
        <p class="bar-caption">
          <!-- RECORDED MEANS A TAKE EXISTS, and it has to match what the
               recordist is told to the line. `row.recorded` is the narrower
               "not asked for again", which said 64 here while Aran and Catrin
               between them had read 109. Both truths, same words as their own
               screens. -->
          {{ taken(row) }} of {{ row.total }} recorded<span v-if="again(row)">, {{ again(row) }} of those to read again</span><span v-if="row.total"> — {{ Math.round(taken(row) / row.total * 100) }}%</span>
          <span v-if="row.uncast" class="uncast"> · {{ row.uncast }} not cast to a voice</span>
          <!-- Cast to a gender, but in a dialect this language has no voice for.
               Counted separately from `uncast` because the remedy is different:
               these lines need a voice tagged with their dialect, not a cast. -->
          <span v-if="row.unrouted" class="uncast"> · {{ row.unrouted }} in a dialect with no voice cast</span>
        </p>

        <ul class="voices">
          <li v-for="(v, i) in row.voices || []" :key="v.voiceId" class="voice">
            <span class="swatch" :class="`seg-${i % 2}`"></span>
            <span class="voice-name">{{ v.name || v.voiceId }}</span>
            <span class="voice-gender">{{ v.gender }}<template v-if="v.dialect && v.dialect !== 'standard'"> · {{ v.dialect }}</template></span>
            <span class="voice-count">{{ taken(v) }} of {{ v.total }}</span>
            <label v-if="v.voiceId.startsWith('human_')" class="human-toggle">
              <input type="checkbox" :checked="recordingDevices[v.voiceId] === 'phone'"
                :disabled="enhancementLoading || enhancementSaving === v.voiceId"
                @change="setRecordingDevice(v.voiceId, $event.target.checked)" />
              <span>Records on a phone</span>
            </label>
            <label v-if="v.voiceId.startsWith('human_')" class="human-toggle enhancement-option">
              <input type="checkbox" :checked="enhancement[v.voiceId] === true"
                :disabled="enhancementLoading || enhancementSaving === v.voiceId"
                @change="setEnhancement(v.voiceId, $event.target.checked)" />
              <span>Resemble Enhance</span>
            </label>
            <button class="copy-btn" @click="copyLink(v.voiceId)">
              {{ copied === v.voiceId ? 'Copied' : 'Copy link' }}
            </button>
            <!-- OPEN, as well as copy (Tom, 2026-09-10: "could do with the link
                 as a link you can open as well as copy"). Copying is for sending
                 the booth to a recordist; opening is for walking into it
                 yourself, which until now meant pasting the link back into the
                 bar. Same affordance the pods page's cast card already carries,
                 deliberately worded and shaped the same. -->
            <a class="open-btn" :href="recordLink(v.voiceId)" target="_blank" rel="noopener">Open &#8599;</a>
            <router-link class="open-btn" :to="`/admin/recording/voice/${encodeURIComponent(v.voiceId)}`">Setup check / Re-record all</router-link>
            <!-- THE THREE JOBS INSIDE ONE TOTAL, named as the booth names them
                 (Tom, 2026-09-02: POD-1 / new sentences / re-recording in this
                 course). Without it "441 lines" is a number with no shape, and
                 this page and the recordist's page cannot be read against each
                 other except in aggregate. -->
            <span v-if="kindParts(v).length" class="voice-kinds">
              <span v-for="k in kindParts(v)" :key="k.key" class="kind">{{ k.label }} {{ k.withTake }}/{{ k.total }}</span>
            </span>
            <!-- WHO ASSIGNED THEM. A voice named by the language's policy and a
                 voice merely cast on a course (no policy row: South Welsh's
                 Dan) both belong on this page; this says which door it was. -->
            <span v-if="v.assignedVia === 'cast'" class="voice-kinds">
              <span class="kind">Cast on {{ (v.courses || []).join(', ') || 'a course' }}</span>
            </span>
            <button class="open-btn" @click="toggleTakes(v.voiceId)">
              {{ takes[v.voiceId] ? 'Hide latest takes' : 'Latest takes' }}
            </button>
            <ul v-if="takes[v.voiceId]" class="takes">
              <li v-if="takes[v.voiceId].loading">Loading…</li>
              <li v-else-if="takes[v.voiceId].error" class="ar-error">{{ takes[v.voiceId].error }}</li>
              <li v-else-if="!takes[v.voiceId].items.length">No takes yet.</li>
              <li v-for="t in takes[v.voiceId].items" :key="t.audioId" class="take">
                <span class="take-meta">{{ t.courseCode }} · {{ t.role }} · {{ new Date(t.recordedAt).toLocaleString() }}</span>
                <span class="take-text">{{ t.text }}</span>
                <!-- Processed beside the untouched phone take (cs #171·AP), so the Resemble switch
                     above is judged by ear on this voice's own recent work. -->
                <span v-if="t.url" class="take-label">Processed<template v-if="t.enhance"> · {{ t.enhance.applied ? 'Resemble Enhance kept' : `Resemble not kept (${ENHANCE_REASONS[t.enhance.reason] || t.enhance.reason || 'no reason recorded'})` }}</template><template v-else> · no Resemble</template></span>
                <audio v-if="t.url" :src="t.url" controls preload="none"></audio>
                <span class="take-label">{{ t.rawUrl ? 'Raw phone take, untrimmed' : 'No raw original kept for this take' }}</span>
                <audio v-if="t.rawUrl" :src="t.rawUrl" controls preload="none"></audio>
              </li>
            </ul>
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>

<script setup>
// Tom's whole side of human recording, and deliberately nothing else: the
// per-LANGUAGE flag, the per-language coverage bar split by its two voices, and
// the link to send each recordist. No per-course toggles, no per-pod gating, no
// per-clip approval — every one of those was a decision nobody was making, on a
// screen someone still had to read.
import { ref, computed, onMounted } from 'vue'
import { recordingApiBase as apiBase, privateBoothLink } from '@/services/recordingApi'
import { useAuth } from '@/composables/useAuth'
import BoothArtistsOverview from '@/components/BoothArtistsOverview.vue'
import BoothPrivateLinks from '@/components/BoothPrivateLinks.vue'

const { getAccessToken } = useAuth()

const rows = ref([])
const loading = ref(true)
const error = ref(null)
const saving = ref(null)
const copied = ref(null)
// voiceId -> { loading, error, items } while its latest-takes list is open.
const takes = ref({})
const enhancement = ref({})
const recordingDevices = ref({})
const backlog = ref(null)
const backlogBusy = ref(false)
async function backlogRequest(plan = false) {
  backlogBusy.value = true
  enhancementError.value = null
  try {
    const res = await fetch(`${apiBase()}/api/recording/enhancement/batch${plan ? '/plan' : ''}`, {
      headers: { ...(await authHeaders()), 'Content-Type': 'application/json' }, ...(plan ? { method: 'POST', body: JSON.stringify({}) } : {})
    })
    if (!res.ok) throw new Error(`Could not ${plan ? 'queue' : 'load'} enhancement backlog (${res.status})`)
    backlog.value = await res.json()
  } catch (e) { enhancementError.value = e.message }
  finally { backlogBusy.value = false }
}
const loadBacklog = () => backlogRequest()
const planBacklog = () => backlogRequest(true)
async function setRecordingDevice(voiceId, phone) {
  enhancementSaving.value = voiceId
  enhancementError.value = null
  try {
    const res = await fetch(`${apiBase()}/api/recording/enhancement/options`, {
      method: 'PUT', headers: { ...(await authHeaders()), 'Content-Type': 'application/json' }, body: JSON.stringify({ voiceId, recordingDevice: phone ? 'phone' : 'other' })
    })
    if (!res.ok) throw new Error(`Could not save recording device (${res.status})`)
    const data = await res.json()
    enhancement.value = data.voices
    recordingDevices.value = data.devices || {}
  } catch (e) { enhancementError.value = e.message }
  finally { enhancementSaving.value = null }
}
const enhancementLoading = ref(true)
const enhancementSaving = ref(null)
const enhancementError = ref(null)
async function loadEnhancement() {
  try {
    const res = await fetch(`${apiBase()}/api/recording/enhancement/options`, { headers: await authHeaders() })
    if (!res.ok) throw new Error(`Could not load enhancement settings (${res.status})`)
    const data = await res.json()
    enhancement.value = data.voices
    recordingDevices.value = data.devices || {}
    if (!data.runtimeEnabled) enhancementError.value = 'Enhancement is paused on the server. Your voice settings are saved.'
  } catch (e) { enhancementError.value = e.message }
  finally { enhancementLoading.value = false }
}
async function setEnhancement(voiceId, enabled) {
  const previous = enhancement.value[voiceId] === true
  enhancement.value = { ...enhancement.value, [voiceId]: enabled }
  enhancementSaving.value = voiceId
  enhancementError.value = null
  try {
    const res = await fetch(`${apiBase()}/api/recording/enhancement/options`, {
      method: 'PUT', headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceId, enabled })
    })
    if (!res.ok) throw new Error(`Could not save enhancement setting (${res.status})`)
    enhancement.value = (await res.json()).voices
  } catch (e) {
    enhancement.value = { ...enhancement.value, [voiceId]: previous }
    enhancementError.value = e.message
    await loadEnhancement()
  }
  finally { enhancementSaving.value = null }
}
onMounted(loadEnhancement)
onMounted(loadBacklog)


// The estate authorises /api/* off a Supabase bearer token, not a cookie —
// every other production-api caller in this app does the same. (credentials:
// 'include' is not just unnecessary here, it is fatal: a server answering
// Access-Control-Allow-Origin:* fails the credentialed CORS check outright.)
async function authHeaders() {
  const token = await getAccessToken()
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }
}

function pct(n, total) {
  if (!total) return '0%'
  return `${Math.max(0, Math.min(100, (n / total) * 100))}%`
}

// ONE DEFINITION OF "RECORDED", SHARED WITH THE RECORDIST'S OWN SCREEN: a take
// exists, whether or not we have asked for it to be read again. The API's
// `recorded` is the narrower "not asked for again" and stays on the wire for
// the run itself; `withTake` is what a person has actually read. The ?? keeps
// this page honest against an older API build that has not shipped the field.
function taken(row) { return row.withTake ?? row.recorded ?? 0 }
function again(row) { return row.again ?? 0 }

// The booth's own headings, so the two screens use one vocabulary. Kinds absent
// from a voice's queue are not drawn — an empty heading is a question with no
// answer (the same rule the recordist roster follows).
const KIND_LABELS = { pod: 'POD-1', seed: 'New sentences', quarry: 'Minimal set', rerecord: 'Re-recording' }
function kindParts(voice) {
  const kinds = voice.kinds || {}
  return Object.keys(KIND_LABELS)
    .filter((k) => kinds[k] && kinds[k].total)
    .map((k) => ({ key: k, label: KIND_LABELS[k], total: kinds[k].total, withTake: kinds[k].withTake ?? 0 }))
}

// The link IS the recordist's identity, so it must be an absolute URL to THIS
// origin — a relative path pasted into a message goes nowhere.
// Since job #380 that means the PRIVATE link, with its key, once the God-admin
// links panel has loaded it; without one it is the bare link grace mode still opens.
function recordLink(voiceId) {
  return privateBoothLink(window.location.origin, voiceId, privateKeys.value[voiceId])
}
const privateKeys = ref({})
const linkVoices = computed(() => rows.value.flatMap((r) => (r.voices || []).map((v) => ({ voiceId: v.voiceId, name: `${v.name || v.voiceId} · ${r.languageName || r.language}` }))))

async function copyLink(voiceId) {
  const link = recordLink(voiceId)
  try {
    await navigator.clipboard.writeText(link)
  } catch {
    // Clipboard is blocked without a secure context or a user gesture on some
    // browsers; a prompt still lets the link be copied by hand.
    window.prompt('Copy this link:', link)
  }
  copied.value = voiceId
  setTimeout(() => { if (copied.value === voiceId) copied.value = null }, 2000)
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const res = await fetch(`${apiBase()}/api/recording/coverage`, { headers: await authHeaders() })
    if (!res.ok) throw new Error(`Could not load coverage (${res.status})`)
    const data = await res.json()
    rows.value = Array.isArray(data) ? data : (data.languages || [])
  } catch (err) {
    error.value = (err && err.message) || 'Network error'
  } finally {
    loading.value = false
  }
}

// The newest stored takes of one recordist, playable. Signed in: artists must
// never see each other's work, so the server answers only Tom, Aran and Kai (or the
// artist themselves) and a 403 here means "not yours to hear" (job #371).
const ENHANCE_REASONS = {
  'quieter-at-safe-peak-cap': 'it came out quieter',
  'enhancer-unavailable-or-no-read': 'the enhancer did not run',
  'unmeasured-level': 'its level could not be measured',
}
async function toggleTakes(voiceId) {
  if (takes.value[voiceId]) {
    const { [voiceId]: _closed, ...rest } = takes.value
    takes.value = rest
    return
  }
  takes.value = { ...takes.value, [voiceId]: { loading: true, error: null, items: [] } }
  try {
    const res = await fetch(`${apiBase()}/api/recording/voice/${encodeURIComponent(voiceId)}/latest-takes?limit=20`, { headers: await authHeaders() })
    if (res.status === 403) throw new Error('Only Tom, Aran and Kai can hear another artist’s takes.')
    if (!res.ok) throw new Error(`Could not load takes (${res.status})`)
    const data = await res.json()
    takes.value = { ...takes.value, [voiceId]: { loading: false, error: null, items: data.takes || [] } }
  } catch (err) {
    takes.value = { ...takes.value, [voiceId]: { loading: false, error: (err && err.message) || 'Network error', items: [] } }
  }
}

async function toggle(row, humanOnly) {
  saving.value = row.language
  try {
    const res = await fetch(`${apiBase()}/api/recording/languages/${encodeURIComponent(row.language)}`, {
      method: 'PUT',
      headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ humanOnly })
    })
    if (!res.ok) throw new Error(`Could not save (${res.status})`)
    row.humanOnly = humanOnly
  } catch (err) {
    error.value = (err && err.message) || 'Could not save that change'
    // Leave the row showing the truth we last had from the server.
    await load()
  } finally {
    saving.value = null
  }
}

onMounted(load)
</script>

<style scoped>
.admin-recording { max-width: 820px; margin: 0 auto; padding: 1.5rem 1rem 3rem; color: var(--color-paper, #f7f7f2); }
h1 { font-family: 'Josefin Sans', sans-serif; font-size: 1.6rem; margin: 0 0 0.3rem; }
.lede { color: var(--color-paper-dim, #c1c1bb); font-size: 0.92rem; margin: 0 0 1.5rem; }
.ar-error { color: #ff9d9d; }
.ar-spinner {
  width: 32px; height: 32px; margin: 2rem auto;
  border: 3px solid var(--color-graphite, #475569);
  border-top-color: var(--color-tungsten, #ffa630);
  border-radius: 50%; animation: ar-spin 1s linear infinite;
}
@keyframes ar-spin { to { transform: rotate(360deg); } }

.lang-list, .voices { list-style: none; margin: 0; padding: 0; }
.lang {
  background: var(--color-shadow, #1e293b);
  border: 1px solid var(--color-graphite, #475569);
  border-radius: 12px; padding: 1rem 1.1rem; margin-bottom: 0.85rem;
}
.lang-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.lang-title { font-family: 'Josefin Sans', sans-serif; font-size: 1.1rem; font-weight: 600; }
.lang-code { font-family: 'IBM Plex Mono', monospace; font-size: 0.7rem; color: var(--color-paper-dim, #c1c1bb); margin-left: 0.5rem; }
.human-toggle { display: inline-flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; cursor: pointer; min-height: 44px; }
.human-toggle input { width: 20px; height: 20px; accent-color: var(--color-emerald, #06ffa5); }
.human-toggle.saving { opacity: 0.5; }

.bar {
  display: flex; height: 12px; border-radius: 6px; overflow: hidden; margin: 0.75rem 0 0.4rem;
  background: var(--color-void, #0f172a); border: 1px solid var(--color-graphite, #475569);
}
.bar-seg { height: 100%; transition: width 0.3s ease; }
.seg-0 { background: var(--color-emerald, #06ffa5); }
.seg-1 { background: var(--color-tungsten, #ffa630); }
.bar-caption { font-size: 0.78rem; color: var(--color-paper-dim, #c1c1bb); margin: 0 0 0.6rem; }
.uncast { color: var(--color-tungsten, #ffa630); }

.voice { display: flex; align-items: center; gap: 0.6rem; padding: 0.35rem 0; font-size: 0.85rem; flex-wrap: wrap; }
.swatch { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
.voice-name { font-weight: 600; }
.voice-gender, .voice-count { color: var(--color-paper-dim, #c1c1bb); font-size: 0.78rem; }
.voice-count { margin-left: auto; font-family: 'IBM Plex Mono', monospace; }
/* Its own row under the voice: a phone has no room for three kinds beside a
   name, a count and a button, and wrapping mid-list reads as noise. */
.voice-kinds { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; padding-left: 1.3rem; }
.kind { color: var(--color-paper-dim, #c1c1bb); font-size: 0.72rem; font-family: 'IBM Plex Mono', monospace; }
.takes { flex-basis: 100%; list-style: none; margin: 0; padding: 0 0 0 1.3rem; }
.take { display: flex; flex-direction: column; gap: 0.15rem; padding: 0.4rem 0; border-top: 1px solid var(--color-graphite, #475569); }
.take-meta { color: var(--color-paper-dim, #c1c1bb); font-size: 0.72rem; font-family: 'IBM Plex Mono', monospace; }
.take audio { width: 100%; max-width: 420px; }
.take-label { color: var(--color-paper-dim, #c1c1bb); font-size: 0.75rem; margin-top: 0.25rem; }
.copy-btn {
  font-family: 'Josefin Sans', sans-serif; font-size: 0.78rem; font-weight: 600;
  color: var(--color-void, #0f172a); background: var(--color-emerald, #06ffa5);
  border: none; border-radius: 6px; padding: 0.45rem 0.8rem; cursor: pointer; min-height: 38px;
}
/* Open sits beside Copy as the quieter twin: same size and hit area so the row
   still reads as one control, outlined rather than filled so Copy stays the
   thing your eye lands on. */
.open-btn {
  font-family: 'Josefin Sans', sans-serif; font-size: 0.78rem; font-weight: 600;
  color: var(--color-emerald, #06ffa5); background: transparent;
  border: 1px solid var(--color-emerald, #06ffa5); border-radius: 6px;
  padding: 0.45rem 0.8rem; min-height: 38px; text-decoration: none;
  display: inline-flex; align-items: center; margin-left: 0.4rem;
}
.open-btn:hover { background: rgba(6, 255, 165, 0.12); }
:root[data-theme="light"] .open-btn { color: #065f46; border-color: #047857; }
.problems-btn {
  display: inline-flex; align-items: center; min-height: 48px; padding: 0 1.1rem; margin: 0 0 1.2rem;
  border-radius: 10px; background: #6d28d9; color: #fff; font-weight: 700; font-size: 1rem; text-decoration: none;
}

:root[data-theme="light"] .lang, :root[data-theme="light"] .bar { border-color: var(--line); }
:root[data-theme="light"] .ar-error { color: var(--danger); }
</style>
