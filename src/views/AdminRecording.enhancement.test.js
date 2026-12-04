// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import AdminRecording from './AdminRecording.vue'
vi.mock('@/services/recordingApi', () => ({ recordingApiBase: () => '', privateBoothLink: () => '/booth' }))
vi.mock('@/composables/useAuth', () => ({ useAuth: () => ({ getAccessToken: async () => 'admin-token' }) }))
const voices = [{ voiceId: 'human_dan_cym_s', name: 'Dan' }, { voiceId: 'human_eleri_cym_s', name: 'Eleri' }, { voiceId: 'human_new_voice', name: 'New reader' }]
function render({ failWrite = false } = {}) {
  const saved = { human_dan_cym_s: true, human_eleri_cym_s: true }
  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    if (url.endsWith('/coverage')) return { ok: true, json: async () => ({ languages: [{ language: 'cym', total: 0, voices }] }) }
    if (url.endsWith('/enhancement/options')) {
      if (opts.method === 'PUT') {
        if (failWrite) return { ok: false, status: 503 }
        const body = JSON.parse(opts.body); saved[body.voiceId] = body.enabled
      }
      return { ok: true, json: async () => ({ voices: { ...saved }, runtimeEnabled: true }) }
    }
    throw new Error(`unexpected URL ${url}`)
  }))
  return mount(AdminRecording, { global: { stubs: { BoothArtistsOverview: true, BoothPrivateLinks: true, RouterLink: true } } })
}
afterEach(() => vi.unstubAllGlobals())
describe('per-human-voice Resemble option', () => {
  it('shows defaults and saves a previously unknown human voice or switches a default off', async () => {
    const wrapper = render(); await flushPromises()
    const inputs = wrapper.findAll('.voice input[type="checkbox"]')
    expect(inputs.map(x => x.element.checked)).toEqual([true, true, false])
    await inputs[2].setValue(true); await flushPromises()
    expect(inputs[2].element.checked).toBe(true)
    expect(fetch).toHaveBeenLastCalledWith('/api/recording/enhancement/options', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ voiceId: 'human_new_voice', enabled: true }) }))
    await inputs[0].setValue(false); await flushPromises(); expect(inputs[0].element.checked).toBe(false)
    wrapper.unmount()
  })
  it('shows a failed save and restores the server setting', async () => {
    const wrapper = render({ failWrite: true }); await flushPromises()
    const input = wrapper.findAll('.voice input[type="checkbox"]')[0]
    await input.setValue(false); await flushPromises()
    expect(wrapper.text()).toContain('Could not save enhancement setting (503)')
    expect(input.element.checked).toBe(true)
    wrapper.unmount()
  })
})
