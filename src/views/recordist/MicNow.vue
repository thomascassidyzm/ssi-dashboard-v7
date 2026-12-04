<template>
  <!-- WHICH MIC, ON THE RECORDING SCREEN (cs #463·AO, Aran 3 Dec 2026: "it also still seems not to be
       using the snowball"). The booth did record on his Snowball, but the only place that said so was
       the Microphone menu inside Lines & settings, so the screen he was reading from never told him.
       One line, always there: the mic's own name and whether the browser is processing it, with a
       small menu to change it. -->
  <div class="mic-now" data-test="mic-now">
    <span class="mic-now-name" data-test="mic-now-name">
      <span class="mic-now-k">Mic</span>
      <strong>{{ name || 'chosen when you tap Start' }}</strong>
      <span v-if="processing" class="mic-now-proc" :class="{ raw: processing === 'raw' }" data-test="mic-now-processing">· {{ processing }}</span>
    </span>
    <label v-if="devices.length > 1" class="mic-now-pick">
      <span class="sr-only">Change microphone</span>
      <select :value="modelValue" :disabled="disabled" data-test="mic-now-select" @change="$emit('choose', $event.target.value)">
        <option v-for="(d, i) in devices" :key="d.deviceId" :value="d.deviceId" :disabled="blocked(d)">{{ d.label || `Microphone ${i + 1}` }}</option>
      </select>
    </label>
  </div>
</template>

<script setup>
defineProps({
  name: { type: String, default: null },
  processing: { type: String, default: null },
  devices: { type: Array, default: () => [] },
  modelValue: { type: String, default: null },
  disabled: { type: Boolean, default: false },
  blocked: { type: Function, default: () => false },
})
defineEmits(['choose'])
</script>

<style scoped>
/* ONE ROW, ONE HEIGHT (cs #919): the picker arrives once the browser lists its mics; wrapping it onto
   a second row then pushed the line being read down. The name ellipsizes instead. */
.mic-now { display: flex; flex-wrap: nowrap; align-items: center; gap: 0.35rem 0.6rem; max-width: 900px; min-height: 32px; margin: 0.35rem auto 0; font-size: 0.85rem; line-height: 1.3; }
.mic-now-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mic-now-k { text-transform: uppercase; letter-spacing: 0.08em; font-size: 0.7rem; opacity: 0.7; margin-right: 0.35rem; }
.mic-now-proc { opacity: 0.8; margin-left: 0.25rem; }
.mic-now-proc.raw { color: var(--color-green, #16a34a); opacity: 1; }
.mic-now-pick { flex: 0 1 auto; min-width: 0; max-width: 50%; }
.mic-now-pick select { max-width: 14rem; width: 100%; padding: 0.3rem 0.4rem; border-radius: 6px; font-size: 0.8rem; min-height: 32px;
  background: var(--color-void, #0f172a); color: var(--color-paper, #f7f7f2); border: 1px solid var(--color-graphite, #475569); }
:root[data-theme="light"] .mic-now-pick select { background: #fff; color: #111827; border-color: #94a3b8; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
