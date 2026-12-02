import { stat } from 'node:fs/promises'
import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { isSafeArg, runFile } from './exec'
import { resolveAliasOrPath } from './paths'

export const DEFAULT_EDITOR = 'Visual Studio Code'

export const schema = z.object({
  path: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .describe(
      'Nama alias proyek (mis. "skripsi") atau path absolut file/folder. Path boleh diawali "~".'
    ),
  editor: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(isSafeArg, 'Nama editor tidak boleh diawali "-" atau berisi karakter kontrol.')
    .optional()
    .describe('Nama aplikasi editor macOS. Kosongkan untuk memakai editor default pengguna.')
})

export const openInEditor = defineTool({
  name: 'open_in_editor',
  description:
    'Membuka file atau folder proyek di aplikasi editor kode. Bisa memakai alias proyek sebagai path.',
  schema,
  handler: async ({ path, editor }, ctx) => {
    const resolved = resolveAliasOrPath(path, ctx.store.getAliases())
    if (!resolved) {
      throw new ToolError(`Path harus absolut, diawali "~", atau nama alias proyek: ${path}`)
    }
    try {
      await stat(resolved)
    } catch {
      throw new ToolError(`Path tidak ditemukan: ${path}`)
    }

    const app = editor ?? (ctx.store.getPreferences().defaultEditor || DEFAULT_EDITOR)
    try {
      await runFile('open', ['-a', app, resolved])
    } catch {
      throw new ToolError(`Gagal membuka ${path} di ${app}. Pastikan aplikasinya terpasang.`)
    }
    return `Membuka ${path} di ${app}.`
  }
})
