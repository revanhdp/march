import { app, Menu, nativeImage, Tray } from 'electron'
import { readFileSync } from 'node:fs'
import trayIcon1x from '../../resources/trayTemplate.png?asset'
import trayIcon2x from '../../resources/trayTemplate@2x.png?asset'

let tray: Tray | null = null

function loadTrayImage(): Electron.NativeImage {
  const image = nativeImage.createEmpty()
  image.addRepresentation({ scaleFactor: 1, buffer: readFileSync(trayIcon1x) })
  image.addRepresentation({ scaleFactor: 2, buffer: readFileSync(trayIcon2x) })
  image.setTemplateImage(true)
  return image
}

export function createTray(handlers: { onOpen: () => void; onSettings: () => void }): void {
  tray = new Tray(loadTrayImage())
  tray.setToolTip('Jarvis')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Buka Jarvis', click: handlers.onOpen },
      { label: 'Pengaturan…', click: handlers.onSettings },
      { type: 'separator' },
      { label: 'Keluar', click: () => app.quit() }
    ])
  )
}
