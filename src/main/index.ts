import { app, globalShortcut, session } from 'electron'
import { optimizer } from '@electron-toolkit/utils'
import { denyAllPending } from './confirm'
import { registerIpc } from './ipc'
import { stopSpeaking } from './speech'
import { DEFAULT_HOTKEY, getSettings } from './store'
import { createTray } from './tray'
import { createOverlay, getOverlay, openSettings, showOverlay, toggleOverlay } from './windows'

let registeredHotkey: string | null = null

function tryRegister(accelerator: string): boolean {
  try {
    return globalShortcut.register(accelerator, toggleOverlay)
  } catch {
    return false // invalid accelerator
  }
}

/** Switches the global hotkey. Restores the previous one if the new one cannot be registered. */
function applyHotkey(accelerator: string): boolean {
  const previous = registeredHotkey
  if (previous) globalShortcut.unregister(previous)
  if (tryRegister(accelerator)) {
    registeredHotkey = accelerator
    return true
  }
  if (previous && tryRegister(previous)) registeredHotkey = previous
  return false
}

/** Only the overlay may use the microphone; every other permission request is denied. */
function lockDownPermissions(): void {
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const mediaTypes = (details as { mediaTypes?: string[] }).mediaTypes ?? []
    callback(
      permission === 'media' &&
        webContents === getOverlay()?.webContents &&
        mediaTypes.length > 0 &&
        mediaTypes.every((type) => type === 'audio')
    )
  })
  ses.setPermissionCheckHandler((webContents, permission, _origin, details) => {
    const mediaType = (details as { mediaType?: string }).mediaType
    return (
      permission === 'media' && webContents === getOverlay()?.webContents && mediaType === 'audio'
    )
  })
}

app.whenReady().then(() => {
  app.dock?.hide()

  // F12 toggles DevTools in development; reload shortcuts are disabled in production.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  lockDownPermissions()
  registerIpc({ applyHotkey })
  createOverlay()
  createTray({ onOpen: showOverlay, onSettings: openSettings })

  const wanted = getSettings().hotkey
  if (!applyHotkey(wanted) && wanted !== DEFAULT_HOTKEY && !applyHotkey(DEFAULT_HOTKEY)) {
    console.warn('[jarvis] failed to register any global hotkey; use the menu bar icon.')
  }
})

// Menu bar style app: keep running with no visible windows.
app.on('window-all-closed', () => {})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  denyAllPending()
  stopSpeaking()
})
