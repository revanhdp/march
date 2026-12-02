import { execFile } from 'node:child_process'
import { vi, type Mock } from 'vitest'
import type { BaseToolContext, ToolStore } from '../types'
import type { Workflows } from '../workflows'

type ExecImpl = (file: string, args: string[]) => { stdout?: string } | Error | void

/** Replaces the (mocked) execFile with `impl`. Returning an Error simulates a failing process. */
export function setExec(impl: ExecImpl = () => undefined): Mock {
  const mock = execFile as unknown as Mock
  mock.mockReset()
  mock.mockImplementation(
    (
      file: string,
      args: string[],
      _options: unknown,
      callback: (error: Error | null, stdout: string, stderr: string) => void
    ) => {
      const result = impl(file, args)
      if (result instanceof Error) callback(result, '', 'failed')
      else callback(null, result?.stdout ?? '', '')
      return { stdin: { end: () => undefined } }
    }
  )
  return mock
}

export function execCalls(): [string, string[]][] {
  return (execFile as unknown as Mock).mock.calls.map(
    (call) => [call[0], call[1]] as [string, string[]]
  )
}

export interface TestContext extends BaseToolContext {
  confirm: Mock<BaseToolContext['confirm']>
  aliases: Record<string, string>
}

export function makeContext(
  overrides: {
    aliases?: Record<string, string>
    allowedDirs?: string[]
    workflows?: Workflows
    preferences?: { defaultEditor: string; favoriteBrowser: string }
    allow?: boolean
  } = {}
): TestContext {
  const aliases = { ...(overrides.aliases ?? {}) }
  const store: ToolStore = {
    getAliases: () => aliases,
    setAlias: (name, path) => {
      aliases[name] = path
    },
    getPreferences: () => overrides.preferences ?? { defaultEditor: '', favoriteBrowser: '' },
    getAllowedDirs: () => overrides.allowedDirs ?? [],
    getWorkflows: () => overrides.workflows ?? {}
  }
  const confirm = vi.fn<BaseToolContext['confirm']>(async () => overrides.allow ?? true)
  return { store, confirm, aliases }
}
