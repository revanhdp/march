import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s: string) => Buffer.from(`enc:${s}`),
    decryptString: (b: Buffer) => b.toString().replace(/^enc:/, '')
  }
}))
vi.mock('electron-store', () => {
  class FakeStore {
    private data: Record<string, unknown>
    constructor(options: { defaults: Record<string, unknown> }) {
      this.data = structuredClone(options.defaults)
    }
    get(key: string): unknown {
      return this.data[key]
    }
    set(key: string, value: unknown): void {
      this.data[key] = value
    }
    has(key: string): boolean {
      return key in this.data
    }
    delete(key: string): void {
      delete this.data[key]
    }
  }
  return { default: FakeStore }
})

import {
  clearApiKey,
  commitSettingsUpdate,
  getApiKey,
  getSettingsView,
  parseSettingsUpdate,
  setApiKey
} from '../store'

describe('settings validation', () => {
  it.each([
    [{ hotkey: 'Space' }],
    [{ hotkey: 'Cmd+Shift+Space; rm' }],
    [{ model: 'bad model!' }],
    [{ allowedSearchDirs: ['relative/path'] }],
    [{ aliases: { 'bad/name': '~/x' } }],
    [{ defaultEditor: '--args' }],
    [{ workflowsJson: '{not json' }],
    [{ workflowsJson: JSON.stringify({ x: [{ tool: 'run_shell', args: {} }] }) }],
    [{ unknownField: true }]
  ])('rejects %j', (input) => {
    expect(parseSettingsUpdate(input).ok).toBe(false)
  })

  it('accepts a valid update and normalises alias names', () => {
    const parsed = parseSettingsUpdate({
      hotkey: 'Alt+Space',
      aliases: { ' Skripsi ': '~/Projects/skripsi' },
      workflowsJson: JSON.stringify({ fokus: [{ tool: 'open_app', args: { app: 'Xcode' } }] })
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    commitSettingsUpdate(parsed.update)
    const view = getSettingsView()
    expect(view.hotkey).toBe('Alt+Space')
    expect(view.aliases).toEqual({ skripsi: '~/Projects/skripsi' })
    expect(JSON.parse(view.workflowsJson)).toHaveProperty('fokus')
  })
})

describe('API key', () => {
  it('is stored encrypted and never exposed through the settings view', () => {
    const key = 'AIza' + 'x'.repeat(30)
    expect(setApiKey(key)).toEqual({ ok: true })
    expect(getApiKey()).toBe(key)
    expect(getSettingsView().hasApiKey).toBe(true)
    expect(JSON.stringify(getSettingsView())).not.toContain(key)
    clearApiKey()
    expect(getApiKey()).toBeUndefined()
    expect(getSettingsView().hasApiKey).toBe(false)
  })

  it.each(['', 'short', 'has space ' + 'x'.repeat(30), 'x'.repeat(300), 42])(
    'rejects invalid key %j',
    (value) => {
      expect(setApiKey(value).ok).toBe(false)
    }
  )
})
