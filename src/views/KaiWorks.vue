<template>
  <!-- Kai's works (cs #794·AR): one phone page. Each queued course, step X of N, when it last moved, its state and,
       when parked, why in plain words. The allowance line on top. Refreshes every 30 s. -->
  <div class="works">
    <h1>Kai's works</h1>

    <section v-if="data?.allowance" class="allowance">
      <div class="big">{{ pct(data.allowance.used) }} used · {{ pct(data.allowance.left) }} left</div>
      <div class="sub">kai-gmail week resets {{ when(data.allowance.resetAt) }} · {{ data.allowance.why }}</div>
    </section>

    <p v-if="error" class="err">{{ error }}</p>
    <p v-if="data?.last_tick_error" class="err">{{ data.last_tick_error }}</p>

    <article v-for="i in data?.items || []" :key="i.course" class="item" :class="i.state">
      <div class="row">
        <strong>{{ i.course }}</strong>
        <span class="state">{{ label(i) }}</span>
      </div>
      <div class="bar"><div :style="{ width: barPct(i) }" /></div>
      <div class="row sub">
        <span>step {{ i.step ?? '?' }} of {{ i.of ?? '?' }}</span>
        <span>last progress {{ i.last_progress_at ? ago(i.last_progress_at) : 'not yet seen' }}</span>
      </div>
      <p v-if="i.cause && i.state !== 'done'" class="cause">{{ i.cause }}</p>
      <div v-if="i.state === 'parked'" class="actions">
        <button @click="ask('try-again', i.course)">Try again</button>
      </div>
    </article>

    <form class="add" @submit.prevent="ask('add', newCourse)">
      <input v-model.trim="newCourse" placeholder="add a course, e.g. glg_for_eng" autocapitalize="off" />
      <button :disabled="!newCourse">Queue</button>
    </form>
    <p v-if="said" class="said">{{ said }}</p>

    <p class="foot">Checked {{ data?.last_tick_at ? ago(data.last_tick_at) : '—' }} · every 2 minutes
      <span v-if="data?.pending?.length"> · {{ data.pending.length }} request(s) waiting for the next check</span></p>

    <details v-if="data?.log?.length">
      <summary>What happened</summary>
      <ul><li v-for="(l, k) in data.log" :key="k">{{ when(l.at) }} — {{ l.text }}</li></ul>
    </details>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { getApiUrl } from '../services/api'

const data = ref(null), error = ref(''), said = ref(''), newCourse = ref('')
let timer = null

async function load() {
  try {
    const r = await fetch(`${getApiUrl()}/api/works`)
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`)
    data.value = await r.json(); error.value = ''
  } catch (e) { error.value = `Could not read the works: ${e.message}` }
}
async function ask(op, course) {
  const r = await fetch(`${getApiUrl()}/api/works/request`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, course }),
  })
  const j = await r.json().catch(() => ({}))
  said.value = r.ok ? `${course}: ${j.note}` : `${course}: ${j.error || r.status}`
  if (r.ok && op === 'add') newCourse.value = ''
  load()
}
const pct = (v) => (v == null ? '?' : `${Math.round(v)}%`)
const barPct = (i) => (i.of ? `${Math.min(100, (100 * (i.step || 0)) / i.of)}%` : '0%')
const when = (t) => (t ? new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
function ago(t) {
  const m = Math.round((Date.now() - Date.parse(t)) / 60000)
  if (m < 1) return 'just now'
  if (m < 90) return `${m} min ago`
  return m < 48 * 60 ? `${(m / 60).toFixed(1)} h ago` : when(t)
}
function label(i) {
  if (i.state === 'running' && i.next_try_at && Date.parse(i.next_try_at) > Date.now()) return `restarting ${ago(i.next_try_at).replace(' ago', '').replace('just now', 'now')}`
  return { waiting: 'waiting', running: 'building', parked: 'parked', done: 'done' }[i.state] || i.state
}

onMounted(() => { load(); timer = setInterval(load, 30000) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.works { max-width: 520px; margin: 0 auto; padding: 16px; font-size: 16px; line-height: 1.4; }
h1 { font-size: 22px; margin: 0 0 12px; }
.allowance { padding: 12px; border-radius: 10px; background: rgba(120, 140, 255, 0.12); margin-bottom: 14px; }
.big { font-size: 20px; font-weight: 600; }
.sub { font-size: 13px; opacity: 0.75; }
.item { padding: 12px; border-radius: 10px; border: 1px solid rgba(128, 128, 128, 0.3); margin-bottom: 10px; }
.item.parked { border-color: #d9822b; background: rgba(217, 130, 43, 0.08); }
.item.done { opacity: 0.6; }
.row { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.state { font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.parked .state { color: #d9822b; }
.bar { height: 6px; background: rgba(128, 128, 128, 0.2); border-radius: 3px; margin: 8px 0 6px; overflow: hidden; }
.bar div { height: 100%; background: #4f7cff; }
.done .bar div { background: #2e9e5b; }
.cause { margin: 8px 0 0; font-size: 14px; }
.actions button, .add button { padding: 8px 14px; border-radius: 8px; border: 0; background: #4f7cff; color: #fff; font-size: 15px; }
.actions { margin-top: 8px; }
.add { display: flex; gap: 8px; margin: 16px 0 4px; }
.add input { flex: 1; padding: 8px; font-size: 15px; border-radius: 8px; border: 1px solid rgba(128, 128, 128, 0.4); }
.err { color: #c0392b; }
.said, .foot { font-size: 13px; opacity: 0.75; }
details { margin-top: 12px; font-size: 13px; }
details ul { padding-left: 16px; }
</style>
