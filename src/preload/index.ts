import { contextBridge, ipcRenderer } from 'electron'
import type {
  ConfirmRequest,
  RunResult,
  SettingsResult,
  SettingsUpdate,
  SettingsView,
  SimpleResult,
  TranscribeResult
} from '../shared/types'

const jarvis = {
  run: (text: string): Promise<RunResult> => ipcRenderer.invoke('jarvis:run', text),
  hide: (): void => ipcRenderer.send('jarvis:hide'),
  openSettings: (): void => ipcRenderer.send('jarvis:open-settings'),
  onFocus: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('focus-input', listener)
    return () => {
      ipcRenderer.removeListener('focus-input', listener)
    }
  },
  onConfirm: (callback: (request: ConfirmRequest) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, request: ConfirmRequest): void =>
      callback(request)
    ipcRenderer.on('jarvis:confirm-request', listener)
    return () => {
      ipcRenderer.removeListener('jarvis:confirm-request', listener)
    }
  },
  answerConfirm: (id: string, allowed: boolean): void =>
    ipcRenderer.send('jarvis:confirm-response', id, allowed),
  requestMic: (): Promise<boolean> => ipcRenderer.invoke('jarvis:mic-access'),
  transcribe: (wav: Uint8Array): Promise<TranscribeResult> =>
    ipcRenderer.invoke('jarvis:transcribe', wav),
  settings: {
    get: (): Promise<SettingsView> => ipcRenderer.invoke('settings:get'),
    update: (update: SettingsUpdate): Promise<SettingsResult> =>
      ipcRenderer.invoke('settings:update', update),
    setApiKey: (key: string): Promise<SimpleResult> =>
      ipcRenderer.invoke('settings:set-api-key', key),
    clearApiKey: (): Promise<SimpleResult> => ipcRenderer.invoke('settings:clear-api-key'),
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke('settings:pick-folder')
  }
}

contextBridge.exposeInMainWorld('jarvis', jarvis)
