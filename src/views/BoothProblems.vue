<template>
  <!-- THE PROBLEMS LIST (Aran, 2026-12-04, cs #948): every line a speaker flagged in the booth, on
       one page, for Tom, Aran and Kai. Fix the words here and the line goes back to its speaker by
       the route that already exists (a take whose words changed is unlinked, so the line is simply
       unrecorded again); a fix to capitals or punctuation keeps the take. -->
  <div class="bp" data-test="booth-problems">
    <p class="bp-back"><router-link to="/admin/recording">← Human recording</router-link></p>
    <h1>Problems</h1>
    <p class="bp-lede">Lines a speaker flagged while recording. Fix the words, or mark the line done if nothing needs to change.</p>

    <!-- Drawn for Aran only, and only while an accepted list is waiting (cs #948). -->
    <SetAsideFiling />

    <p v-if="loading" class="bp-note">Reading the list…</p>
    <p v-else-if="loadError" class="bp-error" data-test="bp-error">{{ loadError }}</p>
    <p v-else-if="!rows.length" class="bp-empty" data-test="bp-empty">No open problems. Nothing is flagged.</p>

    <template v-else>
      <p class="bp-count" data-test="bp-count">{{ rows.length }} {{ rows.length === 1 ? 'line' : 'lines' }} flagged</p>
      <ul class="bp-list">
        <li v-for="p in rows" :key="p.key" class="bp-row" data-test="bp-row">
          <p class="bp-target" data-test="bp-target">{{ p.text || '(no words were sent with this flag)' }}</p>
          <p v-if="p.knownText" class="bp-known">{{ p.knownText }}</p>
          <p v-if="p.note" class="bp-flag-note" data-test="bp-note">“{{ p.note }}”</p>
          <p class="bp-meta">
            <span v-if="p.where">{{ p.where }} · </span>flagged by {{ p.speaker || p.voiceId }} · {{ when(p.flaggedAt) }}
          </p>

          <!-- A POD LINE: its own two boxes. Check first, then Save, as "Edit this line" does. -->
          <div v-if="pod && pod.key === p.key" class="bp-edit" data-test="bp-pod-editor">
            <p v-if="pod.state === 'loading'" class="bp-note">Reading the line…</p>
            <p v-else-if="pod.blocked" class="bp-note" data-test="bp-not-editable">{{ pod.blocked }}</p>
            <template v-else>
              <label class="bp-label" :for="'bp-t-' + p.key">Target words</label>
              <textarea :id="'bp-t-' + p.key" v-model="pod.target" class="bp-box" rows="2" data-test="bp-pod-target" :disabled="pod.busy" @input="pod.plan = null"></textarea>
              <template v-if="pod.hasKnown">
                <label class="bp-label" :for="'bp-k-' + p.key">Known words</label>
                <textarea :id="'bp-k-' + p.key" v-model="pod.known" class="bp-box" rows="2" data-test="bp-pod-known" :disabled="pod.busy" @input="pod.plan = null"></textarea>
              </template>
              <div v-if="pod.plan" class="bp-plan" data-test="bp-plan">
                <p v-for="s in pod.plan" :key="s.side" class="bp-change" :class="'fate-' + s.fate">
                  <span class="bp-side">{{ s.side === 'target' ? 'Target' : 'Known' }}</span>
                  <s>{{ s.before }}</s> → <strong>{{ s.after }}</strong><br />
                  <em>{{ s.words }}</em>
                </p>
              </div>
              <p v-if="pod.error" class="bp-error" data-test="bp-pod-error">{{ pod.error }}</p>
              <div class="bp-actions">
                <button v-if="!pod.plan" type="button" class="bp-go" data-test="bp-check" :disabled="pod.busy || !podDirty" @click="checkPod">{{ pod.busy ? 'Checking…' : 'Check the change' }}</button>
                <button v-else type="button" class="bp-go" data-test="bp-save" :disabled="pod.busy" @click="savePod(p)">{{ pod.busy ? 'Saving…' : 'Save' }}</button>
                <button type="button" class="bp-ghost" :disabled="pod.busy" @click="pod = null">Cancel</button>
              </div>
            </template>
            <div v-if="pod.state === 'loading' || pod.blocked" class="bp-actions">
              <button type="button" class="bp-ghost" @click="pod = null">Close</button>
            </div>
          </div>

          <div v-else class="bp-actions">
            <button type="button" class="bp-go" data-test="bp-edit" :disabled="busyKey === p.key" @click="editWords(p)">Edit words</button>
            <button type="button" class="bp-ghost" data-test="bp-done" :disabled="busyKey === p.key" @click="markDone(p)">{{ busyKey === p.key ? 'Saving…' : 'Mark done' }}</button>
          </div>
          <p v-if="rowError[p.key]" class="bp-error">{{ rowError[p.key] }}</p>
        </li>
      </ul>
    </template>

    <!-- Saved takes that were a little quiet for a plug-in mic (cs #948). The speaker is told nothing. -->
    <section v-if="marks.length || marksError" class="bp-listen" data-test="bp-listen">
      <h2>Worth a listen</h2>
      <p v-if="marksError" class="bp-error">{{ marksError }}</p>
      <template v-else>
        <p class="bp-lede">Saved as normal, but a little quiet. Check they do not sound far from the microphone. The speaker has not been told.</p>
        <ul class="bp-list">
          <li v-for="m in marks" :key="m.audioId" class="bp-row bp-listen-row" data-test="bp-listen-row">
            <p class="bp-target">{{ m.text || m.lineId }}</p>
            <p class="bp-meta">{{ m.voiceId }} · {{ when(m.at) }} · {{ m.voicedDb }} dB</p>
            <audio v-if="m.url" :src="m.url" controls preload="none"></audio>
            <p v-else class="bp-note">This recording could not be loaded.</p>
          </li>
        </ul>
      </template>
    </section>

    <p v-if="doneNote" class="bp-done-note" role="status" data-test="bp-done-note">{{ doneNote }}</p>

    <!-- A seed sentence, LEGO or practice phrase: the booth's own "Edit this line". -->
    <BoothLineEditor
      v-if="rowEdit"
      :line="{ id: rowEdit.lineId }"
      @close="closeRowEdit"
      @applied="rowEdit.applied = true"
      @undone="rowEdit.applied = false"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import BoothLineEditor from './recordist/BoothLineEditor.vue'
import SetAsideFiling from './recordist/SetAsideFiling.vue'
import { listProblems, listWorthAListen, resolveProblem, readPodLine, editPodLine } from './recordist/problems-api.js'

const rows = ref([])
const loading = ref(true)
const loadError = ref('')
const busyKey = ref(null)
const rowError = ref({})
const doneNote = ref('')
const rowEdit = ref(null)
const pod = ref(null)
const marks = ref([])
const marksError = ref('')
let doneTimer = null

const UK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
function when(at) {
  const d = new Date(at)
  return Number.isNaN(d.getTime()) ? '' : UK.format(d)
}
function say(words) {
  doneNote.value = words
  clearTimeout(doneTimer)
  doneTimer = setTimeout(() => { doneNote.value = '' }, 7000)
}

async function load() {
  loading.value = true
  loadError.value = ''
  try { rows.value = await listProblems() } catch (err) {
    loadError.value = err.status === 401 || err.status === 403
      ? 'Only Tom, Aran and Kai can open this list. Sign in and try again.'
      : (err.message || 'The list did not load.')
  } finally { loading.value = false }
}

// Its own load: when it fails, the flagged lines above still show.
async function loadMarks() {
  try { marks.value = await listWorthAListen() } catch (err) {
    if (err.status !== 401 && err.status !== 403) marksError.value = 'The "worth a listen" recordings did not load.'
  }
}

async function resolve(p, resolution, words) {
  busyKey.value = p.key
  rowError.value = { ...rowError.value, [p.key]: '' }
  try {
    await resolveProblem(p.key, resolution)
    rows.value = rows.value.filter((r) => r.key !== p.key)
    say(words)
  } catch (err) {
    // 404: someone else already closed it. It is gone either way.
    if (err.status === 404) rows.value = rows.value.filter((r) => r.key !== p.key)
    else rowError.value = { ...rowError.value, [p.key]: err.message || 'That did not save.' }
  } finally { busyKey.value = null }
}
const markDone = (p) => resolve(p, 'marked done', 'Marked done.')

function editWords(p) {
  if (p.kind === 'seed' || p.kind === 'lego' || p.kind === 'phrase') {
    pod.value = null
    rowEdit.value = { ...p, applied: false }
    return
  }
  openPod(p)
}
// The flag closes when the editor does, and only if the save still stands (it was not undone).
function closeRowEdit() {
  const r = rowEdit.value
  rowEdit.value = null
  if (r && r.applied) resolve(r, 'words edited', 'Words changed. The flag is closed.')
}

async function openPod(p) {
  pod.value = { key: p.key, state: 'loading' }
  try {
    const line = await readPodLine(p.key)
    if (!pod.value || pod.value.key !== p.key) return
    pod.value = {
      key: p.key, state: 'ready', busy: false, plan: null, error: '',
      target: line.targetText || '', known: line.knownText || '',
      wasTarget: line.targetText || '', wasKnown: line.knownText || '', hasKnown: !!line.knownText,
    }
  } catch (err) {
    if (!pod.value || pod.value.key !== p.key) return
    pod.value = { key: p.key, state: 'blocked', blocked: err.message || 'This line cannot be changed from here.' }
  }
}
const podEdit = () => {
  const e = {}
  if (pod.value.target.trim() !== pod.value.wasTarget) e.targetText = pod.value.target
  if (pod.value.hasKnown && pod.value.known.trim() !== pod.value.wasKnown) e.knownText = pod.value.known
  return e
}
const podDirty = computed(() => !!pod.value && pod.value.state === 'ready' && Object.keys(podEdit()).length > 0)
async function checkPod() {
  const st = pod.value
  st.busy = true
  st.error = ''
  try { st.plan = (await editPodLine(st.key, podEdit(), false)).sides } catch (err) { st.error = err.message } finally { st.busy = false }
}
async function savePod(p) {
  const st = pod.value
  st.busy = true
  st.error = ''
  try {
    const out = await editPodLine(st.key, podEdit(), true)
    const again = (out.sides || []).some((s) => s.fate === 'requeued')
    pod.value = null
    await resolve(p, 'words edited', again ? 'Words changed. The line is back with its speaker to record again.' : 'Words changed. The recording is kept.')
  } catch (err) {
    st.error = err.message || 'That did not save.'
    st.plan = null
    st.busy = false
  }
}

onMounted(() => { load(); loadMarks() })
</script>

<style scoped>
.bp { max-width: 820px; margin: 0 auto; padding: 1.5rem 1rem 4rem; color: var(--color-paper, #f7f7f2); }
.bp-back { margin: 0 0 0.6rem; font-size: 0.9rem; }
.bp-back a { color: var(--color-emerald, #06ffa5); text-decoration: none; display: inline-flex; align-items: center; min-height: 44px; }
h1 { font-family: 'Josefin Sans', sans-serif; font-size: 1.6rem; margin: 0 0 0.3rem; }
.bp-lede, .bp-note, .bp-count, .bp-meta { color: var(--color-paper-dim, #c1c1bb); }
.bp-lede { font-size: 0.95rem; margin: 0 0 1.2rem; }
.bp-count { font-size: 0.85rem; margin: 0 0 0.6rem; }
.bp-empty { font-size: 1.05rem; margin: 2rem 0; }
.bp-error { color: #ff9d9d; margin: 0.5rem 0 0; }
.bp-list { list-style: none; margin: 0; padding: 0; }
.bp-row {
  background: var(--color-shadow, #1e293b); border: 1px solid var(--color-graphite, #475569);
  border-left: 6px solid #facc15; border-radius: 12px; padding: 0.9rem 1rem; margin-bottom: 0.8rem;
}
.bp-listen { margin-top: 2.2rem; }
.bp-listen h2 { font-family: 'Josefin Sans', sans-serif; font-size: 1.25rem; margin: 0 0 0.3rem; }
.bp-listen-row { border-left-color: #38bdf8; }
.bp-listen-row audio { display: block; width: 100%; margin-top: 0.6rem; }
.bp-target { font-size: 1.25rem; font-weight: 600; line-height: 1.35; margin: 0; overflow-wrap: anywhere; }
.bp-known { font-size: 1rem; margin: 0.25rem 0 0; color: var(--color-paper-dim, #c1c1bb); overflow-wrap: anywhere; }
.bp-flag-note { margin: 0.55rem 0 0; padding: 0.4rem 0.6rem; border-radius: 8px; background: rgba(250, 204, 21, 0.16); font-size: 1rem; overflow-wrap: anywhere; }
.bp-meta { font-size: 0.82rem; margin: 0.5rem 0 0; }
.bp-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; }
.bp-go, .bp-ghost {
  min-height: 48px; padding: 0 1.1rem; border-radius: 10px; cursor: pointer;
  font-family: inherit; font-size: 1rem; font-weight: 700;
}
.bp-go { background: #6d28d9; color: #fff; border: 0; }
.bp-ghost { background: transparent; color: inherit; border: 1px solid var(--color-graphite, #475569); }
.bp-go:disabled, .bp-ghost:disabled { opacity: 0.45; cursor: not-allowed; }
.bp-edit { margin-top: 0.8rem; padding-top: 0.8rem; border-top: 1px solid var(--color-graphite, #475569); }
.bp-label { display: block; font-size: 0.82rem; font-weight: 600; margin: 0.5rem 0 0.25rem; color: var(--color-paper-dim, #c1c1bb); }
.bp-box {
  width: 100%; box-sizing: border-box; padding: 0.6rem 0.7rem; border-radius: 10px; resize: vertical;
  font-family: inherit; font-size: 1.05rem; line-height: 1.4;
  background: var(--color-void, #0f172a); color: inherit; border: 1px solid var(--color-graphite, #475569);
}
.bp-plan { margin-top: 0.7rem; }
.bp-change { margin: 0 0 0.5rem; padding: 0.5rem 0.65rem; border-radius: 8px; background: rgba(148, 163, 184, 0.14); font-size: 0.95rem; line-height: 1.45; overflow-wrap: anywhere; }
.bp-change.fate-requeued { background: rgba(251, 146, 60, 0.2); }
.bp-change.fate-kept { background: rgba(52, 211, 153, 0.16); }
.bp-side { display: inline-block; margin-right: 0.4rem; font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
.bp-done-note {
  position: fixed; left: 50%; bottom: 1.2rem; transform: translateX(-50%); z-index: 20;
  max-width: calc(100vw - 2rem); margin: 0; padding: 0.7rem 1rem; border-radius: 10px;
  background: #047857; color: #fff; font-weight: 600; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
}
:root[data-theme="light"] .bp { color: #111827; }
:root[data-theme="light"] .bp-back a { color: #065f46; }
:root[data-theme="light"] .bp-lede, :root[data-theme="light"] .bp-note, :root[data-theme="light"] .bp-count,
:root[data-theme="light"] .bp-meta, :root[data-theme="light"] .bp-known, :root[data-theme="light"] .bp-label { color: #4b5563; }
:root[data-theme="light"] .bp-row { background: #fff; border-color: #e5e7eb; border-left-color: #eab308; }
:root[data-theme="light"] .bp-listen-row { border-left-color: #0284c7; }
:root[data-theme="light"] .bp-flag-note { background: #fef9c3; color: #111827; }
:root[data-theme="light"] .bp-ghost { border-color: #9ca3af; }
:root[data-theme="light"] .bp-edit { border-top-color: #e5e7eb; }
:root[data-theme="light"] .bp-box { background: #fff; border-color: #9ca3af; color: #111827; }
:root[data-theme="light"] .bp-error { color: #b91c1c; }
</style>
