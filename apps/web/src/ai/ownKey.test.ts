import { afterEach, describe, expect, it } from 'vitest'
import { aiHeaders, assistantHeaders, cleanOwnKey, keyHint, OWN_KEY_HEADER, removeNvidiaKey, removeOwnKey, saveNvidiaKey, saveOwnKey, setOwnKeyVault, type OwnKeyVault } from './ownKey'
import { providerStore } from './provider'

function memoryVault() {
  const records = new Map<string, Parameters<OwnKeyVault['save']>[1]>()
  const vault: OwnKeyVault = {
    load: async (record) => records.get(record),
    save: async (record, v) => void records.set(record, v),
    clear: async (record) => void records.delete(record),
  }
  return { vault, stored: (record = 'ai-own-key') => records.get(record), records }
}

const KEY = 'sk-ant-api03-' + 'x'.repeat(30) + 'a1b2'

describe('eigen AI-sleutel', () => {
  afterEach(() => setOwnKeyVault(memoryVault().vault))

  it('herkent alleen een Anthropic-sleutel', () => {
    expect(cleanOwnKey(`  ${KEY} `)).toBe(KEY)
    expect(cleanOwnKey('sk-proj-123')).toBeNull()
    expect(keyHint(KEY)).toBe('sk-ant-…a1b2')
  })

  it('bewaart de sleutel versleuteld en stuurt hem mee met een vraag', async () => {
    const m = memoryVault()
    setOwnKeyVault(m.vault)
    expect(await aiHeaders('tok')).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    await saveOwnKey(KEY)
    const sealed = m.stored()!
    expect(sealed.hint).toBe('sk-ant-…a1b2')
    expect(sealed.wrap.extractable).toBe(false)
    expect(new TextDecoder().decode(sealed.data)).not.toContain('sk-ant')
    expect((await aiHeaders('tok'))[OWN_KEY_HEADER]).toBe(KEY)
    await removeOwnKey()
    expect(OWN_KEY_HEADER in (await aiHeaders('tok'))).toBe(false)
  })

  it('weigert iets wat geen sleutel is', async () => {
    await expect(saveOwnKey('mijn wachtwoord')).rejects.toThrow(/sk-ant-/)
  })

  it('stuurt bij Nemotron de NVIDIA-sleutel mee, maar laat de andere AI-diensten bij Claude', async () => {
    const m = memoryVault()
    setOwnKeyVault(m.vault)
    await saveOwnKey(KEY)
    const nvidia = 'nvapi-' + 'y'.repeat(30) + 'q1w2'
    providerStore.set('nemotron')
    try {
      await expect(assistantHeaders('tok')).rejects.toThrow(/geen NVIDIA-sleutel/)
      await saveNvidiaKey(nvidia)
      expect(m.stored('ai-nvidia-key')!.hint).toBe('nvapi-…q1w2')
      expect(new TextDecoder().decode(m.stored('ai-nvidia-key')!.data)).not.toContain('nvapi')
      expect(m.stored()!.hint).toBe('sk-ant-…a1b2')
      expect(await assistantHeaders('tok')).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok', 'x-nexus-ai-provider': 'nemotron', 'x-nexus-nvidia-key': nvidia })
      // Weekoverzicht, geldadvies, kaartjes, studie and darts keep using Claude and the Anthropic key.
      expect(await aiHeaders('tok')).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok', [OWN_KEY_HEADER]: KEY })
      providerStore.set('claude')
      expect(await assistantHeaders('tok')).toEqual(await aiHeaders('tok'))
      await removeNvidiaKey()
      expect(m.stored('ai-nvidia-key')).toBeUndefined()
      expect(m.stored()).toBeDefined()
      await expect(saveNvidiaKey(KEY)).rejects.toThrow(/nvapi-/)
    } finally {
      providerStore.set('claude')
    }
  })
})
