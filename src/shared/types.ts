/** Types shared by the main process, preload and renderer. */

export interface ReplyLine {
  text: string
  isError: boolean
}

export interface RunResult {
  lines: ReplyLine[]
}

export interface ConfirmRequest {
  id: string
  title: string
  detail: string
}

export type TranscribeResult = { ok: true; text: string } | { ok: false; error: string }

export interface SettingsView {
  /** Whether an API key is stored. The key itself never leaves the main process. */
  hasApiKey: boolean
  encryptionAvailable: boolean
  model: string
  hotkey: string
  autoLaunch: boolean
  speakReplies: boolean
  defaultEditor: string
  favoriteBrowser: string
  allowedSearchDirs: string[]
  aliases: Record<string, string>
  workflowsJson: string
}

export type SettingsUpdate = Partial<
  Pick<
    SettingsView,
    | 'model'
    | 'hotkey'
    | 'autoLaunch'
    | 'speakReplies'
    | 'defaultEditor'
    | 'favoriteBrowser'
    | 'allowedSearchDirs'
    | 'aliases'
    | 'workflowsJson'
  >
>

export type SettingsResult = { ok: true; settings: SettingsView } | { ok: false; error: string }

export type SimpleResult = { ok: true } | { ok: false; error: string }
