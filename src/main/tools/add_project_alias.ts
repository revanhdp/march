import { stat } from 'node:fs/promises'
import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { expandHomePath } from './exec'

export const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[\p{L}\p{N} _-]+$/u, 'Nama alias hanya boleh huruf, angka, spasi, "_" dan "-".')
    .transform((value) => value.toLowerCase())
    .describe('Nama alias singkat, mis. "skripsi".'),
  path: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .refine((p) => expandHomePath(p) !== null, 'Path harus absolut atau diawali "~".')
    .describe('Path folder proyek, mis. "~/Projects/skripsi".')
})

export const addProjectAlias = defineTool({
  name: 'add_project_alias',
  description: 'Menyimpan alias baru untuk sebuah folder proyek. Meminta konfirmasi pengguna.',
  schema,
  confirmation: ({ name, path }) => ({
    title: 'Simpan alias proyek?',
    detail: `"${name}" → ${path}`
  }),
  handler: async ({ name, path }, ctx) => {
    const resolved = expandHomePath(path)!
    try {
      if (!(await stat(resolved)).isDirectory()) throw new Error('not a directory')
    } catch {
      throw new ToolError(`Folder tidak ditemukan: ${path}`)
    }
    ctx.store.setAlias(name, path)
    return `Alias "${name}" disimpan untuk ${path}.`
  }
})
