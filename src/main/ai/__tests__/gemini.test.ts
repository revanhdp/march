import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_ITERATIONS, runCommand, transcribeAudio, type RunDeps } from '../gemini'
import { execCalls, makeContext, setExec } from '../../tools/__tests__/testing'

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }))

vi.mock('node:child_process', () => ({ execFile: vi.fn() }))
vi.mock('electron', () => ({ shell: { openExternal: vi.fn(async () => undefined) } }))
vi.mock('@google/genai', () => {
  class ApiError extends Error {
    status: number
    constructor(options: { message: string; status: number }) {
      super(options.message)
      this.status = options.status
    }
  }
  class GoogleGenAI {
    models = { generateContent }
  }
  return { ApiError, GoogleGenAI }
})

const callResponse = (name: string, args: Record<string, unknown>): object => ({
  functionCalls: [{ id: 'call-1', name, args }],
  text: undefined,
  candidates: [
    { content: { role: 'model', parts: [{ functionCall: { id: 'call-1', name, args } }] } }
  ]
})

const textResponse = (text: string): object => ({ functionCalls: undefined, text, candidates: [] })

function deps(): RunDeps {
  return {
    apiKey: 'k'.repeat(30),
    model: 'test-model',
    systemPrompt: 'sys',
    toolContext: makeContext()
  }
}

beforeEach(() => {
  generateContent.mockReset()
  setExec()
})

describe('runCommand', () => {
  it('returns the model text when no tool is called', async () => {
    generateContent.mockResolvedValueOnce(textResponse('Halo!'))
    const result = await runCommand('hai', deps())
    expect(result.lines).toEqual([{ text: 'Halo!', isError: false }])
    expect(generateContent).toHaveBeenCalledOnce()
  })

  it('runs a tool, sends a functionResponse back and returns the final text', async () => {
    generateContent
      .mockResolvedValueOnce(callResponse('open_app', { app: 'Safari' }))
      .mockResolvedValueOnce(textResponse('Safari sudah dibuka.'))

    const result = await runCommand('buka Safari', deps())

    expect(execCalls()).toEqual([['open', ['-a', 'Safari']]])
    expect(result.lines).toEqual([{ text: 'Safari sudah dibuka.', isError: false }])
    const second = generateContent.mock.calls[1][0]
    const last = second.contents.at(-1)
    expect(last.role).toBe('user')
    expect(last.parts[0].functionResponse).toMatchObject({
      id: 'call-1',
      name: 'open_app',
      response: { output: 'Membuka Safari.' }
    })
  })

  it('chains tools: a search result feeds the next call', async () => {
    setExec((file) => (file === 'mdfind' ? { stdout: '/tmp/proposal.docx' } : undefined))
    const ctx = makeContext({ allowedDirs: ['/tmp'], aliases: {} })
    generateContent
      .mockResolvedValueOnce(callResponse('search_files', { query: 'proposal' }))
      .mockResolvedValueOnce(textResponse('selesai'))
    await runCommand('cari proposal', { ...deps(), toolContext: ctx })
    const fed = generateContent.mock.calls[1][0].contents.at(-1).parts[0].functionResponse.response
    expect(fed.output).toContain('/tmp/proposal.docx')
  })

  it('stops after the iteration limit when the model never finishes', async () => {
    generateContent.mockResolvedValue(callResponse('open_app', { app: 'Safari' }))
    const result = await runCommand('loop', deps())
    expect(generateContent).toHaveBeenCalledTimes(MAX_ITERATIONS)
    expect(execCalls()).toHaveLength(MAX_ITERATIONS)
    expect(result.lines.at(-1)).toMatchObject({
      isError: true,
      text: expect.stringContaining('Dihentikan')
    })
  })

  it('feeds unknown tools and invalid arguments back to the model as errors', async () => {
    generateContent
      .mockResolvedValueOnce(callResponse('run_shell', { cmd: 'id' }))
      .mockResolvedValueOnce(callResponse('open_app', { app: '-n' }))
      .mockResolvedValueOnce(textResponse('Maaf, tidak bisa.'))
    const result = await runCommand('x', deps())
    expect(execCalls()).toHaveLength(0)
    const errors = result.lines.filter((l) => l.isError)
    expect(errors).toHaveLength(2)
    // `contents` is the same array on every call, so read the first tool turn by index:
    // [user text, model call, user functionResponse, ...]
    const first = generateContent.mock.calls[1][0].contents[2].parts[0].functionResponse
    expect(first.response.error).toContain('tidak dikenal')
  })

  it('tells the model when the user denied a risky action', async () => {
    const ctx = makeContext({ allow: false })
    generateContent
      .mockResolvedValueOnce(callResponse('quit_app', { app: 'Slack' }))
      .mockResolvedValueOnce(textResponse('Dibatalkan.'))
    await runCommand('tutup slack', { ...deps(), toolContext: ctx })
    expect(execCalls()).toHaveLength(0)
    const fed = generateContent.mock.calls[1][0].contents.at(-1).parts[0].functionResponse.response
    expect(fed.error).toContain('menolak')
  })

  it('maps quota and server errors to friendly messages without leaking details', async () => {
    const { ApiError } = await import('@google/genai')
    const secret = 'raw upstream detail AIza-SECRET'
    const make = (status: number, message = secret): Error =>
      new (ApiError as unknown as new (o: { message: string; status: number }) => Error)({
        message,
        status
      })

    generateContent.mockRejectedValueOnce(make(429, 'RESOURCE_EXHAUSTED quota'))
    expect((await runCommand('x', deps())).lines[0].text).toContain('Kuota Gemini habis sementara')

    generateContent.mockRejectedValueOnce(make(503))
    const server = (await runCommand('x', deps())).lines[0]
    expect(server.isError).toBe(true)
    expect(server.text).not.toContain('SECRET')

    generateContent.mockRejectedValueOnce(new Error('ECONNRESET with key AIza-SECRET'))
    expect((await runCommand('x', deps())).lines[0].text).not.toContain('SECRET')
  })
})

describe('transcribeAudio', () => {
  const wav = (): Uint8Array => {
    const bytes = new Uint8Array(100)
    bytes.set([0x52, 0x49, 0x46, 0x46], 0) // RIFF
    bytes.set([0x57, 0x41, 0x56, 0x45], 8) // WAVE
    return bytes
  }

  it('rejects anything that is not a reasonably sized WAV', async () => {
    expect((await transcribeAudio('text', 'k', 'm')).ok).toBe(false)
    expect((await transcribeAudio(new Uint8Array(100), 'k', 'm')).ok).toBe(false)
    expect((await transcribeAudio(new Uint8Array(3 * 1024 * 1024), 'k', 'm')).ok).toBe(false)
    expect(generateContent).not.toHaveBeenCalled()
  })

  it('returns the trimmed transcript', async () => {
    generateContent.mockResolvedValueOnce({ text: '  buka Safari \n' })
    expect(await transcribeAudio(wav(), 'k', 'm')).toEqual({ ok: true, text: 'buka Safari' })
    const part = generateContent.mock.calls[0][0].contents[0].parts[0]
    expect(part.inlineData.mimeType).toBe('audio/wav')
  })
})
