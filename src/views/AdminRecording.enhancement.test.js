// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import AdminRecording from './AdminRecording.vue'
vi.mock('@/services/recordingApi', () => ({ recordingApiBase: () => '', privateBoothLink: () => '/booth' }))
vi.mock('@/composables/useAuth', () => ({ useAuth: () => ({ getAccessToken: async () => 'admin-token' }) }))
const voices = [{ voiceId: 'human_dan_cym_s', name: 'Dan' }, { voiceId: 'human_eleri_cym_s', name: 'Eleri' }, { voiceId: 'human_new_voice', name: 'New reader' }, { voiceId: 'azure_example', name: 'Synthetic' }]
function render({ failWrite = false } = {}) {
  const devices = {}
  const saved = { human_dan_cym_s: true, human_eleri_cym_s: true }
  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    if (url.endsWith('/coverage')) return { ok: true, json: async () => ({ languages: [{ language: 'cym', total: 0, voices }] }) }
    if (url.endsWith('/enhancement/options')) {
      if (opts.method === 'PUT') {
        if (failWrite) return { ok: false, status: 503 }
        const body = JSON.parse(opts.body); if (body.recordingDevice) { devices[body.voiceId] = body.recordingDevice; saved[body.voiceId] = body.recordingDevice === 'phone' } else saved[body.voiceId] = body.enabled
      }
      return { ok: true, json: async () => ({ voices: { ...saved }, devices, runtimeEnabled: true }) }
    }
    if (url.endsWith('/enhancement/batch')) return { ok: true, json: async () => ({ done: 0, held: 0, left: 0 }) }
    if (url.endsWith('/enhancement/batch/plan')) return { ok: true, json: async () => ({ done: 2, held: 1, left: 3 }) }
    throw new Error(`unexpected URL ${url}`)
  }))
  return mount(AdminRecording, { global: { stubs: { BoothArtistsOverview: true, BoothPrivateLinks: true, RouterLink: true } } })
}
afterEach(() => vi.unstubAllGlobals())
describe('per-human-voice Resemble option', () => {
  it('shows defaults and saves a previously unknown human voice or switches a default off', async () => {
    const wrapper = render(); await flushPromises()
    const inputs = wrapper.findAll('.enhancement-option input[type="checkbox"]')
    expect(inputs.map(x => x.element.checked)).toEqual([true, true, false])
    await inputs[2].setValue(true); await flushPromises()
    expect(inputs[2].element.checked).toBe(true)
    expect(fetch).toHaveBeenLastCalledWith('/api/recording/enhancement/options', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ voiceId: 'human_new_voice', enabled: true }) }))
    await inputs[0].setValue(false); await flushPromises(); expect(inputs[0].element.checked).toBe(false)
    wrapper.unmount()
  })
  it('sets phone defaults and queues backlog through Popty', async () => {
    const wrapper = render(); await flushPromises()
    await wrapper.findAll('.voice input[type="checkbox"]')[4].setValue(true); await flushPromises()
    expect(wrapper.findAll('.enhancement-option input')[2].element.checked).toBe(true)
    const queue = wrapper.findAll('button').find(b => b.text().includes('Queue unenhanced'))
    await queue.trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('2 done · 1 held · 3 left')
    expect(fetch).toHaveBeenLastCalledWith('/api/recording/enhancement/batch/plan', expect.objectContaining({ method: 'POST' }))
    wrapper.unmount()
  })
  it('shows a failed save and restores the server setting', async () => {
    const wrapper = render({ failWrite: true }); await flushPromises()
    const input = wrapper.findAll('.enhancement-option input[type="checkbox"]')[0]
    await input.setValue(false); await flushPromises()
    expect(wrapper.text()).toContain('Could not save enhancement setting (503)')
    expect(input.element.checked).toBe(true)
    wrapper.unmount()
  })
})
