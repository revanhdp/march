import { contextBridge, ipcRenderer } from 'electron'

const jarvis = {
  run: (text: string): Promise<string> => ipcRenderer.invoke('jarvis:run', text),
  hide: (): void => ipcRenderer.send('jarvis:hide'),
  onFocus: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('focus-input', listener)
    return () => {
      ipcRenderer.removeListener('focus-input', listener)
    }
  }
}

contextBridge.exposeInMainWorld('jarvis', jarvis)
