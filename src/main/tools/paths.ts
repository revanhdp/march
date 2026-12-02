import { realpath } from 'node:fs/promises'
import { basename, extname, sep } from 'node:path'
import { expandHomePath } from './exec'
import type { ToolStore } from './types'

/** Resolves either a project alias (e.g. "skripsi") or a path (absolute or "~/...") to an absolute path. */
export function resolveAliasOrPath(input: string, aliases: Record<string, string>): string | null {
  const key = input.trim().toLowerCase()
  const aliased = Object.entries(aliases).find(([name]) => name.trim().toLowerCase() === key)
  return expandHomePath(aliased ? aliased[1] : input)
}

async function safeRealpath(p: string): Promise<string | null> {
  try {
    return await realpath(p)
  } catch {
    return null
  }
}

/** True when `target` (after resolving symlinks) is inside one of `dirs`. */
export async function isInsideDirs(target: string, dirs: readonly string[]): Promise<boolean> {
  const real = await safeRealpath(target)
  if (!real) return false
  for (const dir of dirs) {
    const expanded = expandHomePath(dir)
    const realDir = expanded ? await safeRealpath(expanded) : null
    if (!realDir) continue
    if (real === realDir || real.startsWith(realDir.endsWith(sep) ? realDir : realDir + sep)) {
      return true
    }
  }
  return false
}

/** Directories the user trusts for opening files: search folders plus project aliases. */
export function trustedDirs(store: ToolStore): string[] {
  return [...store.getAllowedDirs(), ...Object.values(store.getAliases())]
}

const BLOCKED_EXTENSIONS = new Set([
  '.app',
  '.command',
  '.tool',
  '.sh',
  '.zsh',
  '.bash',
  '.csh',
  '.terminal',
  '.workflow',
  '.action',
  '.scpt',
  '.scptd',
  '.applescript',
  '.pkg',
  '.mpkg',
  '.dmg',
  '.jar',
  '.webloc',
  '.inetloc',
  '.fileloc',
  '.url',
  '.prefpane',
  '.saver',
  '.appex',
  '.osax',
  '.wflow',
  '.xpc',
  '.kext'
])

/** Files or bundles that macOS would run rather than just display. */
export function isBlockedFile(path: string): boolean {
  if (BLOCKED_EXTENSIONS.has(extname(path).toLowerCase())) return true
  // Anything inside an .app bundle is blocked too.
  return path
    .split(sep)
    .slice(0, -1)
    .some((segment) => segment.toLowerCase().endsWith('.app'))
}

export function displayName(path: string): string {
  return basename(path) || path
}
