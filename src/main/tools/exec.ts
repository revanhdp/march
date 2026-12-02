import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { isAbsolute, join, normalize } from 'node:path'

const DEFAULT_TIMEOUT_MS = 15_000

export interface ExecResult {
  stdout: string
  stderr: string
}

export interface RunOptions {
  timeoutMs?: number
  /** Written to the process's stdin (used to pass text without putting it in argv). */
  input?: string
}

/**
 * Runs a binary with an argument array. Never goes through a shell.
 * Rejects with the original error (which carries `stderr`) on non-zero exit.
 */
export function runFile(
  file: string,
  args: readonly string[],
  options: RunOptions = {}
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      { shell: false, timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          reject(Object.assign(error, { stdout, stderr }))
          return
        }
        resolve({ stdout, stderr })
      }
    )
    if (options.input !== undefined) child?.stdin?.end(options.input)
  })
}

/** Expands a leading `~` to the home directory. Returns null for relative paths. */
export function expandHomePath(input: string): string | null {
  let p = input.trim()
  if (p === '~') p = homedir()
  else if (p.startsWith('~/')) p = join(homedir(), p.slice(2))
  if (!isAbsolute(p)) return null
  return normalize(p)
}

/** Rejects control characters and a leading dash (which `open` would read as a flag). */
export function isSafeArg(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  return !value.startsWith('-') && !/[\u0000-\u001f\u007f]/.test(value)
}
