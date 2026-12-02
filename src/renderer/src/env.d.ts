/// <reference types="vite/client" />

interface JarvisApi {
  /** Sends a natural-language command to the main process and resolves with the reply text. */
  run(text: string): Promise<string>
  /** Hides the overlay window. */
  hide(): void
  /** Subscribes to the overlay being shown. Returns an unsubscribe function. */
  onFocus(callback: () => void): () => void
}

interface Window {
  jarvis: JarvisApi
}
