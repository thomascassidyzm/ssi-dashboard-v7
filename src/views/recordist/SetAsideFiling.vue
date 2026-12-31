<template>
  <!-- TWO PRESSES (Tom's Watson and #528, 2026-12-31, cs #948): save one accepted set-aside take and hear the saved
       version, then the rest, 20 seconds apart. When to press is agreed in the chat; this page cannot see how busy
       Popty is. Every rule about a take is the server's. -->
  <section v-if="allowed" class="saf" data-test="saf">
    <h2>Set-aside words you said are fine</h2>
    <p class="saf-lede">{{ takes.length }} {{ takes.length === 1 ? 'recording' : 'recordings' }} the booth held back. Please wait for the go-ahead in the chat before you press.</p>

    <div class="saf-step">
      <p class="saf-head">1. Save one word and hear it</p>
      <button type="button" class="saf-go" data-test="saf-first" :disabled="!!busy || heard" @click="first">
        {{ busy === 'first' ? 'Saving…' : `Save “${takes[0].word}”` }}
      </button>
      <template v-if="clipUrl">
        <p class="saf-note" data-test="saf-first-saved">“{{ takes[0].word }}” is saved. This is the saved version:</p>
        <audio ref="player" :src="clipUrl" controls data-test="saf-audio" @ended="heard = true" @error="clipFailed"></audio>
      </template>
    </div>

    <div v-if="takes.length > 1" class="saf-step">
      <p class="saf-head">2. If it sounds right, save the rest</p>
      <p class="saf-note">One at a time, 20 seconds apart: about {{ minutes }} {{ minutes === 1 ? 'minute' : 'minutes' }}. Keep this page open. If you close it, start again from step 1 and it carries on where it was.</p>
      <div class="saf-actions">
        <button type="button" class="saf-go" data-test="saf-rest" :disabled="!!busy || !heard || !left.length" @click="rest">
          {{ busy === 'rest' ? 'Saving…' : left.length ? `Save the other ${left.length}` : 'All saved' }}
        </button>
        <button v-if="busy === 'rest'" type="button" class="saf-ghost" data-test="saf-stop" :disabled="halt" @click="halt = true">{{ halt ? 'Stopping…' : 'Stop' }}</button>
      </div>
      <p v-if="clipUrl && !heard" class="saf-note">Listen to the word above to the end first.</p>
    </div>

    <p class="saf-count" role="status" data-test="saf-count">{{ done.size }} of {{ takes.length }} saved<span v-if="now"> · now “{{ now }}”</span></p>
    <p v-if="stopWhy" class="saf-error" role="alert" data-test="saf-stopped">Stopped: {{ stopWhy }}.<template v-if="!halt"> Please say so in the chat.</template></p>
    <div v-if="refused.length" data-test="saf-refused">
      <p class="saf-note">Not saved, and left as they were:</p>
      <ul><li v-for="r in refused" :key="r.parkedId">“{{ r.word }}”: {{ r.why }}</li></ul>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import { useAuth } from '@/composables/useAuth'
import { refileSetAside, readFiledClip } from './problems-api.js'
import { APPROVED } from './set-aside-approved.js'
import { GAP_MS, GIVE_UP_MS, mayFile, fileOne, fileRest, seenFiled, noteFiled } from './set-aside-filing.js'

const { user } = useAuth()
const allowed = computed(() => mayFile(user.value?.email, APPROVED))
const { voiceId, okBasis, takes } = APPROVED

const busy = ref('') // '', 'first' or 'rest'
const halt = ref(false)
const heard = ref(false)
const clipUrl = ref('')
const player = ref(null)
const stopWhy = ref('')
const refused = ref([])
const now = ref('')
const seen = seenFiled()
const done = ref(new Set(takes.filter((t) => seen.has(t.parkedId)).map((t) => t.parkedId)))
const left = computed(() => takes.slice(1).filter((t) => !done.value.has(t.parkedId)))
const minutes = computed(() => Math.max(1, Math.ceil((left.value.length * (GAP_MS + 5000)) / 60_000)))

const deps = {
  // okBy is whoever is signed in at that moment, the same person whose sign-in the request carries.
  send: (t) => { now.value = t.word; return refileSetAside(voiceId, { parkedId: t.parkedId, okBy: user.value?.email, okBasis }, GIVE_UP_MS) },
  readBack: (t) => readFiledClip(voiceId, t.lineId, GIVE_UP_MS),
  wait: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  now: () => Date.now(),
  stopped: () => halt.value || !allowed.value,
}

function keep(take, r) {
  if (r.kind === 'filed' || r.kind === 'already') {
    noteFiled(take.parkedId)
    done.value = new Set(done.value).add(take.parkedId)
  } else if (r.kind === 'refused') refused.value = [...refused.value, { ...take, why: r.why }]
}

async function run(which, work) {
  if (busy.value) return
  busy.value = which
  halt.value = false
  stopWhy.value = ''
  refused.value = []
  try { stopWhy.value = (await work()) || '' } catch (err) { stopWhy.value = err.message || 'something went wrong' } finally {
    busy.value = ''
    now.value = ''
  }
}

const first = () => run('first', async () => {
  clipUrl.value = ''
  const r = await fileOne(takes[0], deps)
  if (r.kind === 'halted') return 'you pressed Stop'
  keep(takes[0], r)
  if (r.kind === 'stop') return r.why
  if (r.kind === 'refused') return 'the first word was not saved, so there is nothing to listen to'
  const url = r.url || (await deps.readBack(takes[0])).data.url
  if (!url) return `“${takes[0].word}” is saved but could not be played`
  if (r.halt) return r.halt
  clipUrl.value = url
  await nextTick()
  player.value?.play?.()?.catch?.(() => {}) // a phone may want its own press on Play
  return ''
})
function clipFailed() {
  clipUrl.value = ''
  stopWhy.value = `“${takes[0].word}” is saved but could not be played`
}

const rest = () => run('rest', async () => {
  let lock = null // a sleeping phone would pause the run
  try { lock = await navigator.wakeLock?.request('screen') } catch { /* not allowed here: it only runs slower */ }
  try { return await fileRest(left.value, deps, keep) } finally { lock?.release?.().catch(() => {}) }
})

// Leaving the page stops the run: the word being sent finishes on the server, and no other is sent.
onBeforeUnmount(() => { halt.value = true })
</script>

<style scoped>
.saf {
  margin: 0 0 1.8rem; padding: 1rem; border-radius: 12px; border: 1px solid var(--color-graphite, #475569);
  border-left: 6px solid #34d399; background: var(--color-shadow, #1e293b);
}
.saf h2 { font-family: 'Josefin Sans', sans-serif; font-size: 1.25rem; margin: 0 0 0.3rem; }
.saf p { margin: 0 0 0.6rem; }
.saf-lede, .saf-note, .saf-count { color: var(--color-paper-dim, #c1c1bb); font-size: 0.95rem; line-height: 1.45; }
.saf-step { margin-top: 1rem; }
.saf-head { font-weight: 700; }
.saf audio { display: block; width: 100%; margin: 0.4rem 0; }
.saf-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.saf-go, .saf-ghost {
  min-height: 48px; padding: 0 1.1rem; border-radius: 10px; cursor: pointer;
  font-family: inherit; font-size: 1rem; font-weight: 700; margin-bottom: 0.6rem;
}
.saf-go { background: #6d28d9; color: #fff; border: 0; }
.saf-ghost { background: transparent; color: inherit; border: 1px solid var(--color-graphite, #475569); }
.saf-go:disabled, .saf-ghost:disabled { opacity: 0.45; cursor: not-allowed; }
.saf .saf-count { margin: 0.6rem 0 0; font-weight: 600; }
.saf-error { color: #ff9d9d; margin-top: 0.6rem !important; }
.saf ul { margin: 0; padding-left: 1.2rem; }
:root[data-theme="light"] .saf { background: #fff; border-color: #e5e7eb; border-left-color: #059669; }
:root[data-theme="light"] .saf-lede, :root[data-theme="light"] .saf-note, :root[data-theme="light"] .saf-count { color: #4b5563; }
:root[data-theme="light"] .saf-ghost { border-color: #9ca3af; }
:root[data-theme="light"] .saf-error { color: #b91c1c; }
</style>
