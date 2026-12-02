/// <reference types="vite/client" />

interface JarvisApi {
  /** Sends a natural-language command to the main process and resolves with the reply lines. */
  run(text: string): Promise<import('../../shared/types').RunResult>
  /** Hides the overlay window. */
  hide(): void
  openSettings(): void
  /** Subscribes to the overlay being shown. Returns an unsubscribe function. */
  onFocus(callback: () => void): () => void
  /** Subscribes to confirmation requests for risky actions. Returns an unsubscribe function. */
  onConfirm(callback: (request: import('../../shared/types').ConfirmRequest) => void): () => void
  answerConfirm(id: string, allowed: boolean): void
  /** Asks macOS for microphone access. Resolves true when granted. */
  requestMic(): Promise<boolean>
  /** Sends a 16-bit PCM WAV recording for transcription. */
  transcribe(wav: Uint8Array): Promise<import('../../shared/types').TranscribeResult>
  settings: {
    get(): Promise<import('../../shared/types').SettingsView>
    update(
      update: import('../../shared/types').SettingsUpdate
    ): Promise<import('../../shared/types').SettingsResult>
    setApiKey(key: string): Promise<import('../../shared/types').SimpleResult>
    clearApiKey(): Promise<import('../../shared/types').SimpleResult>
    pickFolder(): Promise<string | null>
  }
}

interface Window {
  jarvis: JarvisApi
}
