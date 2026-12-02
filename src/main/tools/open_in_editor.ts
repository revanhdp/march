import { stat } from 'node:fs/promises'
import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { expandHomePath, isSafeArg, runFile } from './exec'

export const DEFAULT_EDITOR = 'Visual Studio Code'

export const schema = z.object({
  path: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .describe('Path absolut file atau folder. Boleh diawali "~", mis. "~/Documents".'),
  editor: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(isSafeArg, 'Nama editor tidak boleh diawali "-" atau berisi karakter kontrol.')
    .optional()
    .describe(`Nama aplikasi editor macOS. Default "${DEFAULT_EDITOR}".`)
})

export async function handler({ path, editor }: z.output<typeof schema>): Promise<string> {
  const resolved = expandHomePath(path)
  if (!resolved) {
    throw new ToolError(`Path harus absolut atau diawali "~": ${path}`)
  }
  try {
    await stat(resolved)
  } catch {
    throw new ToolError(`Path tidak ditemukan: ${path}`)
  }

  const app = editor ?? DEFAULT_EDITOR
  try {
    await runFile('open', ['-a', app, resolved])
  } catch {
    throw new ToolError(`Gagal membuka ${path} di ${app}. Pastikan aplikasinya terpasang.`)
  }
  return `Membuka ${path} di ${app}.`
}

export const openInEditor = defineTool({
  name: 'open_in_editor',
  description: 'Membuka file atau folder proyek di aplikasi editor kode (default VS Code).',
  schema,
  handler
})
