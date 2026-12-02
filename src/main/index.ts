import { app, BrowserWindow, globalShortcut, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { optimizer, is } from '@electron-toolkit/utils'
import { z } from 'zod'
import { runCommand } from './ai/gemini'

const TOGGLE_HOTKEY = 'CommandOrControl+Shift+Space'
const WINDOW_WIDTH = 640
const WINDOW_HEIGHT = 180

const commandSchema = z.string().trim().min(1).max(2000)

let overlay: BrowserWindow | null = null

function createOverlay(): BrowserWindow {
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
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
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  // Appear above full-screen apps and on every Space.
  win.setAlwaysOnTop(true, 'floating')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  win.on('blur', () => {
    if (win.webContents.isDevToolsFocused()) return
    win.hide()
  })

  // The overlay never opens other windows or navigates away.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

function showOverlay(): void {
  if (!overlay) return
  overlay.center()
  overlay.show()
  overlay.focus()
  overlay.webContents.send('focus-input')
}

function hideOverlay(): void {
  if (!overlay?.isVisible()) return
  overlay.hide()
  // Return focus to the previously active app.
  if (process.platform === 'darwin') app.hide()
}

function toggleOverlay(): void {
  if (overlay?.isVisible() && overlay.isFocused()) hideOverlay()
  else showOverlay()
}

function isFromOverlay(event: IpcMainInvokeEvent | Electron.IpcMainEvent): boolean {
  return overlay !== null && event.sender === overlay.webContents
}

function registerIpc(): void {
  ipcMain.handle('jarvis:run', async (event, rawText: unknown): Promise<string> => {
    if (!isFromOverlay(event)) throw new Error('Unauthorized sender')
    const parsed = commandSchema.safeParse(rawText)
    if (!parsed.success) return 'Perintah kosong atau terlalu panjang.'
    return runCommand(parsed.data, import.meta.env.MAIN_VITE_GEMINI_API_KEY)
  })

  ipcMain.on('jarvis:hide', (event) => {
    if (!isFromOverlay(event)) return
    hideOverlay()
  })
}

app.whenReady().then(() => {
  app.dock?.hide()

  // F12 toggles DevTools in development; reload shortcuts are disabled in production.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpc()
  overlay = createOverlay()

  if (!globalShortcut.register(TOGGLE_HOTKEY, toggleOverlay)) {
    console.warn(`[jarvis] failed to register hotkey ${TOGGLE_HOTKEY}; it may be in use.`)
  }
})

// Menu bar style app: keep running with no visible windows.
app.on('window-all-closed', () => {})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
