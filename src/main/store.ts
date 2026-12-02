import Store from 'electron-store'
import { safeStorage } from 'electron'
import { z } from 'zod'
import type { SettingsUpdate, SettingsView } from '../shared/types'
import { expandHomePath, isSafeArg } from './tools/exec'
import { DEFAULT_WORKFLOWS, workflowsSchema, type Workflows } from './tools/workflows'
import type { Preferences, ToolStore } from './tools/types'
import { DEFAULT_MODEL } from './ai/models'

export const DEFAULT_HOTKEY = 'CommandOrControl+Shift+Space'

interface StoreShape {
  aliases: Record<string, string>
  preferences: Preferences
  allowedSearchDirs: string[]
  workflows: Workflows
  settings: {
    model: string
    hotkey: string
    autoLaunch: boolean
    speakReplies: boolean
  }
  /** API key encrypted with the macOS Keychain via safeStorage, base64 encoded. */
  encryptedApiKey?: string
}

const store = new Store<StoreShape>({
  defaults: {
    aliases: {},
    preferences: { defaultEditor: '', favoriteBrowser: '' },
    allowedSearchDirs: ['~/Documents', '~/Projects', '~/Desktop'],
    workflows: DEFAULT_WORKFLOWS,
    settings: {
      model: DEFAULT_MODEL,
      hotkey: DEFAULT_HOTKEY,
      autoLaunch: false,
      speakReplies: false
    }
  }
})

// ---- API key (never leaves the main process) -------------------------------------------------

export function encryptionAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

export function getApiKey(): string | undefined {
  const encoded = store.get('encryptedApiKey')
  if (!encoded || !encryptionAvailable()) return undefined
  try {
    return safeStorage.decryptString(Buffer.from(encoded, 'base64'))
  } catch {
    return undefined
  }
}

const apiKeySchema = z
  .string()
  .trim()
  .min(20, 'API key terlalu pendek.')
  .max(256, 'API key terlalu panjang.')
  .regex(/^\S+$/, 'API key tidak boleh mengandung spasi.')

export function setApiKey(raw: unknown): { ok: true } | { ok: false; error: string } {
  const parsed = apiKeySchema.safeParse(raw)
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'API key tidak valid.' }
  if (!encryptionAvailable()) {
    return { ok: false, error: 'Enkripsi Keychain tidak tersedia, API key tidak disimpan.' }
  }
  store.set('encryptedApiKey', safeStorage.encryptString(parsed.data).toString('base64'))
  return { ok: true }
}

export function clearApiKey(): void {
  store.delete('encryptedApiKey')
}

// ---- Settings ----------------------------------------------------------------------------------

export function getSettings(): StoreShape['settings'] {
  return store.get('settings')
}

export function getSettingsView(): SettingsView {
  const settings = store.get('settings')
  const prefs = store.get('preferences')
  return {
    hasApiKey: store.has('encryptedApiKey'),
    encryptionAvailable: encryptionAvailable(),
    model: settings.model,
    hotkey: settings.hotkey,
    autoLaunch: settings.autoLaunch,
    speakReplies: settings.speakReplies,
    defaultEditor: prefs.defaultEditor,
    favoriteBrowser: prefs.favoriteBrowser,
    allowedSearchDirs: store.get('allowedSearchDirs'),
    aliases: store.get('aliases'),
    workflowsJson: JSON.stringify(store.get('workflows'), null, 2)
  }
}

const pathSchema = z
  .string()
  .trim()
  .min(1)
  .max(1024)
  .refine((p) => expandHomePath(p) !== null, 'Path harus absolut atau diawali "~".')

const appNameSchema = z
  .string()
  .trim()
  .max(100)
  .refine(isSafeArg, 'Nama aplikasi tidak boleh diawali "-" atau berisi karakter kontrol.')

const updateSchema = z
  .object({
    model: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9._-]{1,64}$/, 'Nama model tidak valid.'),
    hotkey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]+(\+[A-Za-z0-9]+)+$/, 'Hotkey harus berupa kombinasi, mis. Alt+Space.'),
    autoLaunch: z.boolean(),
    speakReplies: z.boolean(),
    defaultEditor: appNameSchema,
    favoriteBrowser: appNameSchema,
    allowedSearchDirs: z.array(pathSchema).max(20),
    aliases: z.record(
      z
        .string()
        .trim()
        .min(1)
        .max(40)
        .regex(/^[\p{L}\p{N} _-]+$/u, 'Nama alias hanya boleh huruf, angka, spasi, "_" dan "-".'),
      pathSchema
    ),
    workflowsJson: z.string().max(20_000)
  })
  .partial()
  .strict()

export type ParsedUpdate = Omit<SettingsUpdate, 'workflowsJson'> & { workflows?: Workflows }

export function parseSettingsUpdate(
  raw: unknown
): { ok: true; update: ParsedUpdate } | { ok: false; error: string } {
  const parsed = updateSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }

  const { workflowsJson, ...rest } = parsed.data
  const update: ParsedUpdate = { ...rest }
  if (update.aliases) {
    update.aliases = Object.fromEntries(
      Object.entries(update.aliases).map(([name, path]) => [name.trim().toLowerCase(), path])
    )
  }
  if (workflowsJson !== undefined) {
    let json: unknown
    try {
      json = JSON.parse(workflowsJson)
    } catch {
      return { ok: false, error: 'Workflow bukan JSON yang valid.' }
    }
    const workflows = workflowsSchema.safeParse(json)
    if (!workflows.success) {
      return { ok: false, error: `Workflow tidak valid: ${z.prettifyError(workflows.error)}` }
    }
    update.workflows = workflows.data
  }
  return { ok: true, update }
}

export function commitSettingsUpdate(update: ParsedUpdate): void {
  const settings = store.get('settings')
  const prefs = store.get('preferences')
  store.set('settings', {
    model: update.model ?? settings.model,
    hotkey: update.hotkey ?? settings.hotkey,
    autoLaunch: update.autoLaunch ?? settings.autoLaunch,
    speakReplies: update.speakReplies ?? settings.speakReplies
  })
  store.set('preferences', {
    defaultEditor: update.defaultEditor ?? prefs.defaultEditor,
    favoriteBrowser: update.favoriteBrowser ?? prefs.favoriteBrowser
  })
  if (update.allowedSearchDirs) store.set('allowedSearchDirs', update.allowedSearchDirs)
  if (update.aliases) store.set('aliases', update.aliases)
  if (update.workflows) store.set('workflows', update.workflows)
}

// ---- Adapter for the tools ---------------------------------------------------------------------

export const toolStore: ToolStore = {
  getAliases: () => store.get('aliases'),
  setAlias: (name, path) => store.set('aliases', { ...store.get('aliases'), [name]: path }),
  getPreferences: () => store.get('preferences'),
  getAllowedDirs: () => store.get('allowedSearchDirs'),
  getWorkflows: () => store.get('workflows')
}
