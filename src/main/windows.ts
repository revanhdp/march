import { app, BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'

const OVERLAY_WIDTH = 640
const OVERLAY_HEIGHT = 180

type SenderEvent = IpcMainInvokeEvent | IpcMainEvent

let overlay: BrowserWindow | null = null
let settings: BrowserWindow | null = null

const secureWebPreferences = {
  preload: join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true
} as const

function lockNavigation(win: BrowserWindow): void {
  // These windows never open other windows or navigate away from the app.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
}

function load(win: BrowserWindow, hash: string): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}${hash ? `#${hash}` : ''}`)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
  }
}

export function createOverlay(): BrowserWindow {
  const win = new BrowserWindow({
    width: OVERLAY_WIDTH,
    height: OVERLAY_HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: secureWebPreferences
  })

  // Appear above full-screen apps and on every Space.
  win.setAlwaysOnTop(true, 'floating')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  win.on('blur', () => {
    if (win.webContents.isDevToolsFocused()) return
    win.hide()
  })

  lockNavigation(win)
  load(win, '')
  overlay = win
  return win
}

export function getOverlay(): BrowserWindow | null {
  return overlay
}

export function showOverlay(): void {
  if (!overlay) return
  overlay.center()
  overlay.show()
  overlay.focus()
  overlay.webContents.send('focus-input')
}

export function hideOverlay(): void {
  if (!overlay?.isVisible()) return
  overlay.hide()
  // Return focus to the previously active app, unless the settings window is in use.
  if (process.platform === 'darwin' && !settings?.isVisible()) app.hide()
}

export function toggleOverlay(): void {
  if (overlay?.isVisible() && overlay.isFocused()) hideOverlay()
  else showOverlay()
}

export function openSettings(): void {
  if (settings && !settings.isDestroyed()) {
    settings.show()
    settings.focus()
    app.focus({ steal: true })
    return
  }
  const win = new BrowserWindow({
    width: 620,
    height: 760,
    minWidth: 520,
    minHeight: 480,
    show: false,
    title: 'Pengaturan Jarvis',
    backgroundColor: '#171717',
    webPreferences: secureWebPreferences
  })
  lockNavigation(win)
  win.once('ready-to-show', () => {
    win.show()
    app.focus({ steal: true })
  })
  win.on('closed', () => {
    settings = null
  })
  load(win, 'settings')
  settings = win
}

export function getSettingsWindow(): BrowserWindow | null {
  return settings && !settings.isDestroyed() ? settings : null
}

export function isFromOverlay(event: SenderEvent): boolean {
  return overlay !== null && event.sender === overlay.webContents
}

export function isFromSettings(event: SenderEvent): boolean {
  return settings !== null && !settings.isDestroyed() && event.sender === settings.webContents
}
