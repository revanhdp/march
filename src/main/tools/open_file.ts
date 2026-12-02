import { stat } from 'node:fs/promises'
import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { runFile } from './exec'
import { isBlockedFile, isInsideDirs, resolveAliasOrPath, trustedDirs } from './paths'

export const schema = z.object({
  path: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .describe('Path absolut file atau folder (hasil search_files), atau alias proyek.')
})

export const openFile = defineTool({
  name: 'open_file',
  description:
    'Membuka file atau folder dengan aplikasi default macOS. Hanya untuk path di dalam folder yang diizinkan pengguna.',
  schema,
  handler: async ({ path }, ctx) => {
    const resolved = resolveAliasOrPath(path, ctx.store.getAliases())
    if (!resolved) throw new ToolError(`Path harus absolut atau diawali "~": ${path}`)
    try {
      await stat(resolved)
    } catch {
      throw new ToolError(`Path tidak ditemukan: ${path}`)
    }
    if (!(await isInsideDirs(resolved, trustedDirs(ctx.store)))) {
      throw new ToolError(
        'Path berada di luar folder yang diizinkan. Tambahkan folder itu di Pengaturan bila memang perlu.'
      )
    }
    if (isBlockedFile(resolved)) {
      throw new ToolError('Jenis file ini bisa dieksekusi sistem, jadi tidak akan dibuka otomatis.')
    }
    try {
      await runFile('open', [resolved])
    } catch {
      throw new ToolError(`Gagal membuka ${path}.`)
    }
    return `Membuka ${path}.`
  }
})
