import { shell } from 'electron'
import { z } from 'zod'
import { defineTool, ToolError } from './types'

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:'])

/** Adds `https://` when no scheme is given, then parses. Returns null if invalid. */
export function normalizeUrl(input: string): URL | null {
  const raw = /^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`
  try {
    return new URL(raw)
  } catch {
    return null
  }
}

export const schema = z.object({
  url: z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .transform((value, ctx) => {
      const url = normalizeUrl(value)
      if (!url || !ALLOWED_PROTOCOLS.has(url.protocol) || !url.hostname) {
        ctx.addIssue({ code: 'custom', message: 'Hanya URL http/https yang diizinkan.' })
        return z.NEVER
      }
      return url.href
    })
    .describe('URL http atau https, mis. "https://github.com".')
})

export async function handler({ url }: z.output<typeof schema>): Promise<string> {
  try {
    await shell.openExternal(url)
  } catch {
    throw new ToolError(`Gagal membuka ${url}.`)
  }
  return `Membuka ${url}.`
}

export const openUrl = defineTool({
  name: 'open_url',
  description: 'Membuka URL http/https di browser default.',
  schema,
  handler
})
