import { app, dialog, ipcMain, systemPreferences } from 'electron'
import { homedir } from 'node:os'
import { z } from 'zod'
import type { RunResult, SettingsResult, SimpleResult, TranscribeResult } from '../shared/types'
import { runCommand, transcribeAudio } from './ai/gemini'
import { buildSystemPrompt } from './ai/prompt'
import { answerConfirmation, requestConfirmation } from './confirm'
import { speak, stopSpeaking } from './speech'
import {
  clearApiKey,
  commitSettingsUpdate,
  getApiKey,
  getSettings,
  getSettingsView,
  parseSettingsUpdate,
  setApiKey,
  toolStore
} from './store'
import type { BaseToolContext } from './tools'
import {
  getOverlay,
  getSettingsWindow,
  hideOverlay,
  isFromOverlay,
  isFromSettings,
  openSettings,
  showOverlay
} from './windows'

const commandSchema = z.string().trim().min(1).max(2000)

const toolContext: BaseToolContext = {
  store: toolStore,
  confirm: (request) => {
    const overlay = getOverlay()
    if (!overlay) return Promise.resolve(false)
    return requestConfirmation(overlay, request, showOverlay)
  }
}

function errorResult(text: string): RunResult {
  return { lines: [{ text, isError: true }] }
}

function applyAutoLaunch(enabled: boolean): void {
  // Registering the dev Electron binary as a login item would be wrong, so only when packaged.
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: enabled })
}

function displayPath(path: string): string {
  const home = homedir()
  return path === home || path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path
}

async function requestMicrophoneAccess(): Promise<boolean> {
  if (process.platform !== 'darwin') return true
  const status = systemPreferences.getMediaAccessStatus('microphone')
  if (status === 'granted') return true
  if (status === 'denied' || status === 'restricted') return false
  return systemPreferences.askForMediaAccess('microphone')
}

export function registerIpc(deps: { applyHotkey: (accelerator: string) => boolean }): void {
  let busy = false

  // ---- Overlay ----------------------------------------------------------------------------

  ipcMain.handle('jarvis:run', async (event, rawText: unknown): Promise<RunResult> => {
    if (!isFromOverlay(event)) throw new Error('Unauthorized sender')
    const parsed = commandSchema.safeParse(rawText)
    if (!parsed.success) return errorResult('Perintah kosong atau terlalu panjang.')
    if (busy) return errorResult('Jarvis masih mengerjakan perintah sebelumnya.')

    const apiKey = getApiKey()
    if (!apiKey) {
      return errorResult('API key Gemini belum diatur. Buka Pengaturan (ikon ⚙ di bawah).')
    }

    busy = true
    try {
      stopSpeaking()
      const settings = getSettings()
      const result = await runCommand(parsed.data, {
        apiKey,
        model: settings.model,
        systemPrompt: buildSystemPrompt({
          aliases: toolStore.getAliases(),
          preferences: toolStore.getPreferences(),
          workflowNames: Object.keys(toolStore.getWorkflows())
        }),
        toolContext
      })
      if (settings.speakReplies) {
        speak(
          result.lines
            .filter((line) => !line.isError)
            .map((line) => line.text)
            .join('. ')
        )
      }
      return result
    } finally {
      busy = false
    }
  })

  ipcMain.on('jarvis:hide', (event) => {
    if (isFromOverlay(event)) hideOverlay()
  })

  ipcMain.on('jarvis:confirm-response', (event, id: unknown, allowed: unknown) => {
    if (isFromOverlay(event)) answerConfirmation(id, allowed)
  })

  ipcMain.on('jarvis:open-settings', (event) => {
    if (isFromOverlay(event)) openSettings()
  })

  ipcMain.handle('jarvis:mic-access', async (event): Promise<boolean> => {
    if (!isFromOverlay(event)) throw new Error('Unauthorized sender')
    return requestMicrophoneAccess()
  })

  ipcMain.handle('jarvis:transcribe', async (event, audio: unknown): Promise<TranscribeResult> => {
    if (!isFromOverlay(event)) throw new Error('Unauthorized sender')
    const apiKey = getApiKey()
    if (!apiKey) return { ok: false, error: 'API key Gemini belum diatur.' }
    return transcribeAudio(audio, apiKey, getSettings().model)
  })

  // ---- Settings window --------------------------------------------------------------------

  ipcMain.handle('settings:get', (event) => {
    if (!isFromSettings(event)) throw new Error('Unauthorized sender')
    return getSettingsView()
  })

  ipcMain.handle('settings:update', (event, raw: unknown): SettingsResult => {
    if (!isFromSettings(event)) throw new Error('Unauthorized sender')
    const parsed = parseSettingsUpdate(raw)
    if (!parsed.ok) return parsed

    const { update } = parsed
    if (
      update.hotkey &&
      update.hotkey !== getSettings().hotkey &&
      !deps.applyHotkey(update.hotkey)
    ) {
      return {
        ok: false,
        error: 'Hotkey tidak bisa dipakai. Mungkin sudah dipakai aplikasi atau sistem lain.'
      }
    }
    commitSettingsUpdate(update)
    if (update.autoLaunch !== undefined) applyAutoLaunch(update.autoLaunch)
    return { ok: true, settings: getSettingsView() }
  })

  ipcMain.handle('settings:set-api-key', (event, key: unknown): SimpleResult => {
    if (!isFromSettings(event)) throw new Error('Unauthorized sender')
    return setApiKey(key)
  })

  ipcMain.handle('settings:clear-api-key', (event): SimpleResult => {
    if (!isFromSettings(event)) throw new Error('Unauthorized sender')
    clearApiKey()
    return { ok: true }
  })

  ipcMain.handle('settings:pick-folder', async (event): Promise<string | null> => {
    if (!isFromSettings(event)) throw new Error('Unauthorized sender')
    const win = getSettingsWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
    const picked = result.filePaths[0]
    return result.canceled || !picked ? null : displayPath(picked)
  })
}
