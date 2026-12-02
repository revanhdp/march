import { randomUUID } from 'node:crypto'
import type { BrowserWindow } from 'electron'
import type { ConfirmRequest } from '../shared/types'
import type { ConfirmationRequest } from './tools'

const TIMEOUT_MS = 60_000

interface Pending {
  resolve: (allowed: boolean) => void
  timer: NodeJS.Timeout
}

const pending = new Map<string, Pending>()

/** Shows a confirmation prompt in the overlay and waits for Allow or Deny (deny on timeout). */
export function requestConfirmation(
  window: BrowserWindow,
  request: ConfirmationRequest,
  ensureVisible: () => void
): Promise<boolean> {
  return new Promise((resolve) => {
    const id = randomUUID()
    const timer = setTimeout(() => settle(id, false), TIMEOUT_MS)
    pending.set(id, { resolve, timer })

    const payload: ConfirmRequest = { id, title: request.title, detail: request.detail }
    ensureVisible()
    window.webContents.send('jarvis:confirm-request', payload)
  })
}

function settle(id: string, allowed: boolean): void {
  const entry = pending.get(id)
  if (!entry) return
  clearTimeout(entry.timer)
  pending.delete(id)
  entry.resolve(allowed)
}

/** Called from IPC. Unknown or already settled ids are ignored. */
export function answerConfirmation(id: unknown, allowed: unknown): void {
  if (typeof id !== 'string') return
  settle(id, allowed === true)
}

export function denyAllPending(): void {
  for (const id of [...pending.keys()]) settle(id, false)
}
