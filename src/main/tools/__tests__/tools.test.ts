import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { shell } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { functionDeclarations, runTool } from '..'
import { workflowsSchema } from '../workflows'
import { execCalls, makeContext, setExec } from './testing'

vi.mock('node:child_process', () => ({ execFile: vi.fn() }))
vi.mock('electron', () => ({ shell: { openExternal: vi.fn(async () => undefined) } }))

let dir: string

beforeEach(async () => {
  setExec()
  vi.mocked(shell.openExternal).mockClear()
  dir = await realpath(await mkdtemp(join(tmpdir(), 'jarvis-test-')))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('registry', () => {
  it('rejects unknown tools, including a generic shell tool', async () => {
    const ctx = makeContext()
    for (const name of ['run_shell', 'run_any_command', undefined]) {
      const result = await runTool(name, { cmd: 'rm -rf /' }, ctx)
      expect(result.ok).toBe(false)
    }
    expect(execCalls()).toHaveLength(0)
  })

  it('exposes only allow-listed tools to Gemini', () => {
    expect(functionDeclarations.map((d) => d.name).sort()).toEqual([
      'add_project_alias',
      'list_projects',
      'open_app',
      'open_file',
      'open_in_editor',
      'open_url',
      'quit_app',
      'run_applescript',
      'run_workflow',
      'search_files'
    ])
  })
})

describe('open_app', () => {
  it('runs `open -a` with an argument array', async () => {
    const result = await runTool('open_app', { app: 'Safari' }, makeContext())
    expect(result.ok).toBe(true)
    expect(execCalls()).toEqual([['open', ['-a', 'Safari']]])
  })

  it.each([{}, { app: 42 }, { app: '' }, { app: '-n' }, { app: 'Safari\nx' }])(
    'rejects invalid arguments %j without running anything',
    async (args) => {
      const result = await runTool('open_app', args, makeContext())
      expect(result.ok).toBe(false)
      expect(execCalls()).toHaveLength(0)
    }
  )

  it('reports a friendly error when the app cannot be opened', async () => {
    setExec(() => new Error('not found'))
    const result = await runTool('open_app', { app: 'Nope' }, makeContext())
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('Nope') })
  })
})

describe('open_url', () => {
  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'mailto:a@b.c', 'ftp://x.y'])(
    'rejects %s',
    async (url) => {
      const result = await runTool('open_url', { url }, makeContext())
      expect(result.ok).toBe(false)
      expect(shell.openExternal).not.toHaveBeenCalled()
    }
  )

  it('adds https:// and uses the default browser', async () => {
    const result = await runTool('open_url', { url: 'github.com' }, makeContext())
    expect(result.ok).toBe(true)
    expect(shell.openExternal).toHaveBeenCalledWith('https://github.com/')
  })

  it('opens in the browser named by the model or the user preference', async () => {
    await runTool('open_url', { url: 'https://a.com', browser: 'Safari' }, makeContext())
    await runTool(
      'open_url',
      { url: 'https://b.com' },
      makeContext({ preferences: { defaultEditor: '', favoriteBrowser: 'Google Chrome' } })
    )
    expect(execCalls()).toEqual([
      ['open', ['-a', 'Safari', 'https://a.com/']],
      ['open', ['-a', 'Google Chrome', 'https://b.com/']]
    ])
    expect(shell.openExternal).not.toHaveBeenCalled()
  })

  it('rejects a browser name that looks like a flag', async () => {
    const result = await runTool(
      'open_url',
      { url: 'https://a.com', browser: '--args' },
      makeContext()
    )
    expect(result.ok).toBe(false)
  })
})

describe('open_in_editor', () => {
  it('rejects relative paths and missing paths', async () => {
    expect((await runTool('open_in_editor', { path: 'Documents' }, makeContext())).ok).toBe(false)
    expect((await runTool('open_in_editor', { path: join(dir, 'nope') }, makeContext())).ok).toBe(
      false
    )
    expect(execCalls()).toHaveLength(0)
  })

  it('uses the default editor from preferences and resolves aliases', async () => {
    const ctx = makeContext({
      aliases: { skripsi: dir },
      preferences: { defaultEditor: 'Cursor', favoriteBrowser: '' }
    })
    const result = await runTool('open_in_editor', { path: 'Skripsi' }, ctx)
    expect(result.ok).toBe(true)
    expect(execCalls()).toEqual([['open', ['-a', 'Cursor', dir]]])
  })

  it('finds a project folder by its bare name inside the allowed folders', async () => {
    const project = join(dir, 'clean-porto')
    const nested = join(project, 'porto-v3')
    await mkdir(nested, { recursive: true })
    setExec((file) =>
      file === 'mdfind'
        ? { stdout: [nested, project, join(dir, 'clean-porto.md')].join('\n') }
        : undefined
    )
    const ctx = makeContext({ allowedDirs: [dir] })
    const result = await runTool(
      'open_in_editor',
      { path: 'Clean-Porto', editor: 'Antigravity' },
      ctx
    )
    expect(result.ok).toBe(true)
    expect(execCalls()).toContainEqual(['open', ['-a', 'Antigravity', project]])
    expect(execCalls()).toContainEqual(['mdfind', ['-onlyin', dir, '-name', 'Clean-Porto']])
  })

  it('asks for a full path when several folders share the name', async () => {
    const a = join(dir, 'a', 'app')
    const b = join(dir, 'b', 'app')
    await mkdir(a, { recursive: true })
    await mkdir(b, { recursive: true })
    setExec((file) => (file === 'mdfind' ? { stdout: `${a}\n${b}` } : undefined))
    const result = await runTool(
      'open_in_editor',
      { path: 'app' },
      makeContext({ allowedDirs: [dir] })
    )
    expect(result.ok).toBe(false)
    expect(result.message).toContain('2 folder')
    expect(execCalls().some(([file]) => file === 'open')).toBe(false)
  })

  it('does not search for names that look like flags', async () => {
    const result = await runTool(
      'open_in_editor',
      { path: '-n' },
      makeContext({ allowedDirs: [dir] })
    )
    expect(result.ok).toBe(false)
    expect(execCalls()).toHaveLength(0)
  })

  it('falls back to VS Code and expands ~', async () => {
    const result = await runTool('open_in_editor', { path: '~' }, makeContext())
    expect(result.ok).toBe(true)
    expect(execCalls()).toEqual([['open', ['-a', 'Visual Studio Code', homedir()]]])
  })
})

describe('open_file', () => {
  it('opens files inside an allowed folder only', async () => {
    const inside = join(dir, 'proposal.docx')
    await writeFile(inside, 'x')
    const outsideDir = await realpath(await mkdtemp(join(tmpdir(), 'jarvis-outside-')))
    const outside = join(outsideDir, 'secret.txt')
    await writeFile(outside, 'x')
    const ctx = makeContext({ allowedDirs: [dir] })

    expect((await runTool('open_file', { path: inside }, ctx)).ok).toBe(true)
    expect(execCalls()).toEqual([['open', [inside]]])

    expect((await runTool('open_file', { path: outside }, ctx)).ok).toBe(false)
    expect(execCalls()).toHaveLength(1)
    await rm(outsideDir, { recursive: true, force: true })
  })

  it('does not follow a symlink out of the allowed folder', async () => {
    const outsideDir = await realpath(await mkdtemp(join(tmpdir(), 'jarvis-outside-')))
    await writeFile(join(outsideDir, 'secret.txt'), 'x')
    const link = join(dir, 'link.txt')
    await symlink(join(outsideDir, 'secret.txt'), link)

    const result = await runTool('open_file', { path: link }, makeContext({ allowedDirs: [dir] }))
    expect(result.ok).toBe(false)
    expect(execCalls()).toHaveLength(0)
    await rm(outsideDir, { recursive: true, force: true })
  })

  it.each(['run.command', 'x.sh', 'Tool.app', 'a.workflow', 'x.pkg'])(
    'refuses to open executable type %s',
    async (name) => {
      const file = join(dir, name)
      await mkdir(file, { recursive: true })
      const result = await runTool('open_file', { path: file }, makeContext({ allowedDirs: [dir] }))
      expect(result.ok).toBe(false)
      expect(execCalls()).toHaveLength(0)
    }
  )
})

describe('search_files', () => {
  it('queries mdfind per allowed folder, filters noise and caps the results', async () => {
    setExec((file, args) => {
      expect(file).toBe('mdfind')
      const lines = Array.from({ length: 12 }, (_, i) => `${args[1]}/proposal-${i}.docx`)
      return { stdout: [...lines, `${args[1]}/node_modules/x/proposal.js`].join('\n') }
    })
    const result = await runTool(
      'search_files',
      { query: 'proposal' },
      makeContext({ allowedDirs: [dir] })
    )
    expect(result.ok).toBe(true)
    expect(execCalls()[0]).toEqual(['mdfind', ['-onlyin', dir, '-name', 'proposal']])
    const paths = (result.message as string).split('\n').slice(1)
    expect(paths).toHaveLength(10)
    expect(paths.some((p) => p.includes('node_modules'))).toBe(false)
  })

  it('honours a smaller limit and reports empty results', async () => {
    setExec(() => ({ stdout: 'a\nb\nc' }))
    const ctx = makeContext({ allowedDirs: [dir] })
    const limited = await runTool('search_files', { query: 'x', limit: 2 }, ctx)
    expect((limited.message as string).split('\n')).toHaveLength(3)

    setExec(() => ({ stdout: '' }))
    const empty = await runTool('search_files', { query: 'x' }, ctx)
    expect(empty).toMatchObject({ ok: true, message: expect.stringContaining('Tidak ada') })
  })

  it('needs allowed folders and a safe query', async () => {
    expect((await runTool('search_files', { query: 'x' }, makeContext())).ok).toBe(false)
    const ctx = makeContext({ allowedDirs: [dir] })
    expect((await runTool('search_files', { query: '-name' }, ctx)).ok).toBe(false)
    expect((await runTool('search_files', { query: 'x', limit: 99 }, ctx)).ok).toBe(false)
  })
})

describe('project aliases', () => {
  it('asks for confirmation and stores a lower-cased alias', async () => {
    const ctx = makeContext({ allow: true })
    const result = await runTool('add_project_alias', { name: 'Skripsi', path: dir }, ctx)
    expect(result.ok).toBe(true)
    expect(ctx.confirm).toHaveBeenCalledOnce()
    expect(ctx.aliases).toEqual({ skripsi: dir })
  })

  it('stores nothing when the user denies', async () => {
    const ctx = makeContext({ allow: false })
    const result = await runTool('add_project_alias', { name: 'x', path: dir }, ctx)
    expect(result).toMatchObject({ ok: false, denied: true })
    expect(ctx.aliases).toEqual({})
  })

  it('rejects missing folders and lists aliases', async () => {
    const ctx = makeContext({ aliases: { kantor: '~/Work/app' } })
    expect(
      (await runTool('add_project_alias', { name: 'x', path: join(dir, 'nope') }, ctx)).ok
    ).toBe(false)
    expect(await runTool('list_projects', {}, ctx)).toEqual({
      ok: true,
      message: 'kantor → ~/Work/app'
    })
  })
})

describe('quit_app', () => {
  it('does not run anything when the user denies', async () => {
    const result = await runTool('quit_app', { app: 'Slack' }, makeContext({ allow: false }))
    expect(result).toMatchObject({ ok: false, denied: true })
    expect(execCalls()).toHaveLength(0)
  })

  it('passes the app name as argv, never inside the script text', async () => {
    const ctx = makeContext({ allow: true })
    const result = await runTool('quit_app', { app: 'Slack' }, ctx)
    expect(result.ok).toBe(true)
    const [file, args] = execCalls()[0]
    expect(file).toBe('osascript')
    expect(args.at(-1)).toBe('Slack')
    expect(args.slice(0, -1).join(' ')).not.toContain('Slack')
  })

  it('rejects names that could break out of a script', async () => {
    const ctx = makeContext({ allow: true })
    for (const app of ['Slack"; do shell script "id', '-x', 'A\nB']) {
      expect((await runTool('quit_app', { app }, ctx)).ok).toBe(false)
    }
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(execCalls()).toHaveLength(0)
  })
})

describe('run_applescript', () => {
  it('only runs fixed templates', async () => {
    const ctx = makeContext()
    await runTool('run_applescript', { template: 'set_volume', value: 30 }, ctx)
    await runTool('run_applescript', { template: 'mute' }, ctx)
    expect(execCalls()).toEqual([
      ['osascript', ['-e', 'set volume output volume 30']],
      ['osascript', ['-e', 'set volume output muted true']]
    ])
  })

  it.each([
    { template: 'set_volume' },
    { template: 'set_volume', value: 101 },
    { template: 'set_volume', value: 1.5 },
    { template: 'do shell script "id"' },
    { template: 'set_volume', value: '30; beep' }
  ])('rejects %j', async (args) => {
    expect((await runTool('run_applescript', args, makeContext())).ok).toBe(false)
    expect(execCalls()).toHaveLength(0)
  })

  it('runs a Shortcut for Do Not Disturb and explains when it is missing', async () => {
    const ctx = makeContext()
    expect((await runTool('run_applescript', { template: 'dnd_on' }, ctx)).ok).toBe(true)
    expect(execCalls()[0]).toEqual(['shortcuts', ['run', 'Jarvis DND On']])

    setExec(() => new Error('no shortcut'))
    const missing = await runTool('run_applescript', { template: 'dnd_off' }, ctx)
    expect(missing).toMatchObject({ ok: false, message: expect.stringContaining('Jarvis DND Off') })
  })
})

describe('run_workflow', () => {
  const workflows = workflowsSchema.parse({
    'mode fokus': [
      { tool: 'quit_app', args: { app: 'Slack' } },
      { tool: 'open_app', args: { app: 'Xcode' } }
    ],
    rusak: [
      { tool: 'open_app', args: { app: 'Safari' } },
      { tool: 'open_app', args: { app: '-bad' } },
      { tool: 'open_app', args: { app: 'Never' } }
    ]
  })

  it('confirms once and then runs every step in order', async () => {
    const ctx = makeContext({ workflows, allow: true })
    const result = await runTool('run_workflow', { name: 'Mode Fokus' }, ctx)
    expect(result.ok).toBe(true)
    expect(ctx.confirm).toHaveBeenCalledOnce()
    expect(execCalls().map(([file, args]) => `${file} ${args.at(-1)}`)).toEqual([
      'osascript Slack',
      'open Xcode'
    ])
  })

  it('runs nothing when the user denies', async () => {
    const result = await runTool(
      'run_workflow',
      { name: 'mode fokus' },
      makeContext({ workflows, allow: false })
    )
    expect(result).toMatchObject({ ok: false, denied: true })
    expect(execCalls()).toHaveLength(0)
  })

  it('stops at the first failing step', async () => {
    const result = await runTool('run_workflow', { name: 'rusak' }, makeContext({ workflows }))
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('langkah 2') })
    expect(execCalls()).toHaveLength(1)
  })

  it('reports unknown workflows with the available names', async () => {
    const result = await runTool('run_workflow', { name: 'nope' }, makeContext({ workflows }))
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('mode fokus') })
  })

  it('does not allow recursion or tools outside the allow-list', () => {
    expect(
      workflowsSchema.safeParse({ x: [{ tool: 'run_workflow', args: { name: 'x' } }] }).success
    ).toBe(false)
    expect(workflowsSchema.safeParse({ x: [{ tool: 'run_shell', args: {} }] }).success).toBe(false)
    expect(workflowsSchema.safeParse({ x: [] }).success).toBe(false)
  })
})
