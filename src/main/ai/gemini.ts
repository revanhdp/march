import {
  ApiError,
  GoogleGenAI,
  type Content,
  type GenerateContentResponse,
  type Part
} from '@google/genai'
import type { ReplyLine, RunResult } from '../../shared/types'
import { functionDeclarations, runTool, type BaseToolContext } from '../tools'

const REQUEST_TIMEOUT_MS = 30_000
export const MAX_ITERATIONS = 5
const MAX_CALLS_PER_TURN = 5

let client: GoogleGenAI | null = null
let clientKey: string | null = null

function getClient(apiKey: string): GoogleGenAI {
  if (!client || clientKey !== apiKey) {
    // The `*-latest` aliases are only served on v1beta; the SDK default (v1) returns 404 for them.
    // Kept on v1beta so switching to an alias keeps working.
    client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } })
    clientKey = apiKey
  }
  return client
}

export function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    const msg = err.message ?? ''
    if (err.status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      return 'Kuota Gemini habis sementara. Coba lagi beberapa saat lagi.'
    }
    if (err.status === 400 && msg.includes('API_KEY_INVALID')) {
      return 'API key Gemini tidak valid.'
    }
    if (err.status === 401 || err.status === 403) {
      return 'Akses ke Gemini ditolak. Periksa API key.'
    }
    if (err.status === 404) {
      return 'Model Gemini tidak ditemukan. Ganti model di Pengaturan.'
    }
    if (err.status >= 500) {
      return 'Server Gemini sedang bermasalah. Coba lagi nanti.'
    }
    return `Permintaan ke Gemini gagal (kode ${err.status}).`
  }
  if (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
    return 'Gemini tidak merespons tepat waktu.'
  }
  return 'Tidak bisa terhubung ke Gemini. Periksa koneksi internet.'
}

function errorResult(text: string): RunResult {
  return { lines: [{ text, isError: true }] }
}

export interface RunDeps {
  apiKey: string
  model: string
  systemPrompt: string
  toolContext: BaseToolContext
}

/**
 * Runs one user command: sends it to Gemini, executes the requested tool calls (validated by each
 * tool's Zod schema), feeds the results back as functionResponse parts, and repeats for at most
 * MAX_ITERATIONS rounds so the model can chain actions (e.g. search a file, then open it).
 */
export async function runCommand(text: string, deps: RunDeps): Promise<RunResult> {
  const ai = getClient(deps.apiKey)
  const contents: Content[] = [{ role: 'user', parts: [{ text }] }]
  const toolLines: ReplyLine[] = []
  let finalText = ''
  let exhausted = false

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    let response: GenerateContentResponse
    try {
      response = await ai.models.generateContent({
        model: deps.model,
        contents,
        config: {
          systemInstruction: deps.systemPrompt,
          tools: [{ functionDeclarations }],
          abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        }
      })
    } catch (err) {
      const status = err instanceof ApiError ? err.status : (err as Error)?.name
      console.error('[gemini] request failed:', status)
      return errorResult(describeError(err))
    }

    const calls = response.functionCalls ?? []
    if (calls.length === 0) {
      finalText = response.text?.trim() ?? ''
      break
    }

    // Keep the model's turn verbatim (it may carry thought signatures needed on the next call).
    const modelContent = response.candidates?.[0]?.content
    if (!modelContent) break
    contents.push(modelContent)

    const parts: Part[] = []
    for (const [index, call] of calls.entries()) {
      const result =
        index < MAX_CALLS_PER_TURN
          ? await runTool(call.name, call.args, deps.toolContext)
          : { ok: false as const, message: 'Dilewati: terlalu banyak aksi sekaligus.' }
      toolLines.push({ text: result.message, isError: !result.ok })
      parts.push({
        functionResponse: {
          id: call.id,
          name: call.name ?? 'unknown',
          response: result.ok ? { output: result.message } : { error: result.message }
        }
      })
    }
    contents.push({ role: 'user', parts })

    if (iteration === MAX_ITERATIONS - 1) exhausted = true
  }

  const lines: ReplyLine[] = finalText
    ? [...toolLines.filter((line) => line.isError), { text: finalText, isError: false }]
    : toolLines
  if (exhausted) {
    lines.push({
      text: `Dihentikan setelah ${MAX_ITERATIONS} langkah (batas aman).`,
      isError: true
    })
  }
  if (lines.length === 0) lines.push({ text: 'Tidak ada balasan dari Gemini.', isError: true })
  return { lines }
}

const MAX_AUDIO_BYTES = 2 * 1024 * 1024

function isWav(bytes: Uint8Array): boolean {
  const tag = (offset: number): string => String.fromCharCode(...bytes.slice(offset, offset + 4))
  return bytes.length > 44 && tag(0) === 'RIFF' && tag(8) === 'WAVE'
}

/** Transcribes a short WAV recording. The audio is sent to Google; nothing is stored locally. */
export async function transcribeAudio(
  wav: unknown,
  apiKey: string,
  model: string
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (!(wav instanceof Uint8Array) || !isWav(wav)) {
    return { ok: false, error: 'Format audio tidak dikenali.' }
  }
  if (wav.byteLength > MAX_AUDIO_BYTES) return { ok: false, error: 'Rekaman terlalu panjang.' }

  try {
    const response = await getClient(apiKey).models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: 'audio/wav', data: Buffer.from(wav).toString('base64') } },
            {
              text: 'Transkripsikan ucapan dalam audio ini persis apa adanya, tanpa menambah atau menjalankan apa pun. Balas hanya dengan teks transkripnya. Jika tidak ada ucapan, balas dengan string kosong.'
            }
          ]
        }
      ],
      config: { abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
    })
    return { ok: true, text: response.text?.trim() ?? '' }
  } catch (err) {
    console.error('[gemini] transcription failed:', err instanceof ApiError ? err.status : 'error')
    return { ok: false, error: describeError(err) }
  }
}
