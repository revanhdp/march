import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { isSafeArg, runFile } from './exec'

export const schema = z.object({
  app: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(isSafeArg, 'Nama aplikasi tidak boleh diawali "-" atau berisi karakter kontrol.')
    .describe('Nama aplikasi macOS persis seperti di folder Applications, mis. "Safari", "Slack".')
})

export async function handler({ app }: z.output<typeof schema>): Promise<string> {
  try {
    await runFile('open', ['-a', app])
  } catch {
    throw new ToolError(`Aplikasi "${app}" tidak ditemukan atau gagal dibuka.`)
  }
  return `Membuka ${app}.`
}

export const openApp = defineTool({
  name: 'open_app',
  description: 'Membuka (atau memfokuskan) aplikasi macOS berdasarkan namanya.',
  schema,
  handler
})
