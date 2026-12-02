import { ApiError, GoogleGenAI } from '@google/genai'
import { functionDeclarations, runTool } from '../tools'
import { buildSystemPrompt } from './prompt'

/** Alias that always points to the newest Flash release. Swap for a pinned ID if needed. */
export const GEMINI_MODEL = 'gemini-flash-latest'

const REQUEST_TIMEOUT_MS = 30_000
const MAX_TOOL_CALLS_PER_REQUEST = 5

let client: GoogleGenAI | null = null
let clientKey: string | null = null

function getClient(apiKey: string): GoogleGenAI {
  if (!client || clientKey !== apiKey) {
    client = new GoogleGenAI({ apiKey })
    clientKey = apiKey
  }
  return client
}

function describeError(err: unknown): string {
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

/**
 * Sends one user command to Gemini, executes any requested tool calls
 * (validated by each tool's Zod schema) and returns a short summary for the UI.
 */
export async function runCommand(text: string, apiKey: string | undefined): Promise<string> {
  if (!apiKey) {
    return 'API key Gemini belum diatur. Isi MAIN_VITE_GEMINI_API_KEY di file .env.'
  }

  let response
  try {
    response = await getClient(apiKey).models.generateContent({
      model: GEMINI_MODEL,
      contents: text,
      config: {
        systemInstruction: buildSystemPrompt(),
        tools: [{ functionDeclarations }],
        abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      }
    })
  } catch (err) {
    const status = err instanceof ApiError ? err.status : (err as Error)?.name
    console.error('[gemini] request failed:', status)
    return describeError(err)
  }

  const calls = response.functionCalls ?? []
  if (calls.length === 0) {
    return response.text?.trim() || 'Tidak ada balasan dari Gemini.'
  }

  const lines: string[] = []
  for (const call of calls.slice(0, MAX_TOOL_CALLS_PER_REQUEST)) {
    const result = await runTool(call.name, call.args)
    lines.push(result.ok ? result.message : `⚠️ ${result.message}`)
  }
  if (calls.length > MAX_TOOL_CALLS_PER_REQUEST) {
    lines.push(
      `⚠️ ${calls.length - MAX_TOOL_CALLS_PER_REQUEST} aksi lain dilewati (batas per perintah).`
    )
  }
  return lines.join('\n')
}
