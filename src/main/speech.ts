import { execFile, type ChildProcess } from 'node:child_process'

const VOICE = 'Damayanti' // Indonesian voice that ships with macOS
const MAX_SPOKEN_CHARS = 400

let current: ChildProcess | null = null

export function stopSpeaking(): void {
  current?.kill()
  current = null
}

/** Speaks text with the built-in `say` command. The text goes through stdin, not argv. */
export function speak(text: string): void {
  const spoken = text.trim().slice(0, MAX_SPOKEN_CHARS)
  if (!spoken) return
  stopSpeaking()
  const child = execFile('say', ['-v', VOICE, '-f', '-'], { shell: false }, () => {
    if (current === child) current = null
  })
  current = child
  child.stdin?.end(spoken)
}
