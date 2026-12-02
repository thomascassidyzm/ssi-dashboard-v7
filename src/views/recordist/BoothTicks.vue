<template>
  <!-- The booth home's tick list (job #347, Option C): one box per script, and one per batch of
       new sentences. Ticks steer Up next only (booth-home.js). -->
  <div class="bt">
    <h3 class="bt-h">What I'm doing</h3>
    <p class="bt-sub">Tick what you are recording. Unticked work is hidden from the cards, and Up next only offers ticked work.</p>
    <template v-for="t in tickables" :key="t.key">
      <div class="bt-row">
        <label class="bt-chk" :data-test="`tick-${t.key}`">
          <input type="checkbox" :checked="ticked(t.key)" :disabled="t.locked" @change="$emit('tick', t.key, $event.target.checked)" />
          <span class="bt-grow"><b>{{ t.title }}</b><small>{{ countWords(t) }}{{ t.counting ? ' · counting…' : '' }}{{ t.locked ? ' · opens after pass 1' : '' }}</small></span>
        </label>
        <!-- Outside the label on purpose: a tap here opens the list, it never ticks the section. -->
        <button
          v-if="hasBatchTicks(t) && ticked(t.key) && openBatches(t).length"
          type="button" class="bt-fold" :data-test="`fold-${t.key}`"
          :aria-expanded="isOpen(t.key) ? 'true' : 'false'"
          @click="toggle(t.key)"
        >{{ openBatches(t).length }} {{ t.kind === 'health' ? (openBatches(t).length === 1 ? 'section' : 'sections') : openBatches(t).length === 1 ? 'batch' : 'batches' }} {{ isOpen(t.key) ? '▾' : '▸' }}</button>
      </div>
      <template v-if="hasBatchTicks(t) && ticked(t.key) && isOpen(t.key)">
        <div v-for="b in openBatches(t)" :key="b.n" class="bt-row bt-sub-row">
          <label class="bt-chk">
            <input type="checkbox" :checked="ticked(batchTickId(t.key, b.n))" @change="$emit('tick', batchTickId(t.key, b.n), $event.target.checked)" />
            <span v-if="t.kind === 'health'" class="bt-grow">{{ batchName(t, b) }}<small>{{ b.recorded >= b.total ? `✓ all ${b.total} recorded` : `${b.total - b.recorded} left of ${b.total}` }}</small></span>
            <span v-else class="bt-grow">{{ batchName(t, b) }}<small>{{ t.kind === 'lego' ? 'LEGOs' : t.kind === 'introsentence' ? 'Introductions' : 'Sentences' }} {{ b.from }}–{{ b.to }} · {{ b.total - b.recorded }} left</small></span>
          </label>
          <!-- Outside the label: a tap opens the batch (job #697), it never ticks it. -->
          <button type="button" class="bt-fold" :data-test="`open-${t.key}-${b.n}`" @click="$emit('open', t.key, b.n)">Open ›</button>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup>
// A SECTION'S BATCHES ARE FOLDED until opened (Aran, 2026-10-14, job #392): the section tickbox
// stays in view, and its batches sit behind a "N batches ▸" button. Open or shut is remembered
// per section on this device (booth-home.js), on the wide panel and the phone's list alike.
import { ref } from 'vue'
import { batchTickId, hasBatchTicks, loadTicksOpen, saveTicksOpen } from './booth-home.js'
defineProps({
  tickables: { type: Array, required: true },
  ticked: { type: Function, required: true },
  batchName: { type: Function, required: true },
})
defineEmits(['tick', 'open'])

const open = ref(loadTicksOpen())
const isOpen = (key) => open.value.includes(key)
function toggle(key) {
  open.value = isOpen(key) ? open.value.filter((k) => k !== key) : [...open.value, key]
  saveTicksOpen(open.value)
}
// A Health card lists EVERY section, finished ones too (cs #851, Aran's rule that every section is always listed).
const openBatches = (t) => (t.batches || []).filter((b) => t.kind === 'health' || b.recorded < b.total)
// A FINISHED SECTION STAYS LISTED (job #823), marked as finished rather than dropped. "Finished"
// counts takes still uploading on this device (#791), so it says which.
function countWords(t) {
  const total = (t.total || 0).toLocaleString('en-GB')
  const left = Math.max(0, (t.total || 0) - (t.recorded || 0) - (t.uploading || 0))
  if (t.total > 0 && left === 0) return t.uploading ? `✓ all ${total} read · ${t.uploading.toLocaleString('en-GB')} still uploading` : `✓ all ${total} recorded`
  return `${left.toLocaleString('en-GB')} left of ${total}`
}
</script>

<style scoped>
.bt-h { font-size: 1.05rem; margin: 0 0 0.2rem; }
.bt-sub { color: var(--color-paper-dim, #c1c1bb); font-size: 0.88rem; margin: 0 0 0.4rem; }
.bt-row { display: flex; align-items: center; gap: 0.4rem; border-top: 1px solid var(--color-graphite, #475569); }
.bt-row .bt-chk { flex: 1; min-width: 0; border-top: none; }
.bt-fold {
  flex: none; min-height: 44px; padding: 0.3rem 0.65rem; font-size: 0.85rem; font-weight: 600; cursor: pointer;
  color: inherit; background: transparent; border: 1px solid var(--color-graphite, #475569); border-radius: 999px;
}
:root[data-theme="light"] .bt-row, :root[data-theme="light"] .bt-fold { border-color: var(--line, #d4d4cf); }
.bt-chk { display: flex; gap: 0.65rem; align-items: center; padding: 0.55rem 0.1rem; border-top: 1px solid var(--color-graphite, #475569); cursor: pointer; min-height: 44px; }
.bt-chk input { width: 22px; height: 22px; flex: none; accent-color: var(--color-emerald, #06ffa5); }
.bt-sub-row { padding-left: 1.6rem; border-top-style: dashed; }
.bt-sub-row .bt-chk { padding-left: 0; }
.bt-grow { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow-wrap: anywhere; }
.bt-grow small { color: var(--color-paper-dim, #c1c1bb); font-size: 0.82rem; }
</style>
