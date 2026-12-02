import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { expandHomePath, isSafeArg, runFile } from './exec'

const MAX_RESULTS = 10
const EXCLUDED_SEGMENTS = new Set(['node_modules', '.git', '.Trash', 'Library'])

export const schema = z.object({
  query: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine(isSafeArg, 'Kata kunci tidak boleh diawali "-" atau berisi karakter kontrol.')
    .describe('Bagian dari nama file yang dicari, mis. "proposal".'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_RESULTS)
    .optional()
    .describe(`Jumlah hasil maksimal (1-${MAX_RESULTS}). Default ${MAX_RESULTS}.`)
})

function isExcluded(path: string): boolean {
  return path.split('/').some((segment) => EXCLUDED_SEGMENTS.has(segment))
}

export const searchFiles = defineTool({
  name: 'search_files',
  description:
    'Mencari file berdasarkan nama lewat Spotlight, hanya di folder yang diizinkan pengguna. Mengembalikan daftar path.',
  schema,
  handler: async ({ query, limit }, ctx) => {
    const dirs = ctx.store
      .getAllowedDirs()
      .map(expandHomePath)
      .filter((dir): dir is string => dir !== null)
    if (dirs.length === 0) {
      throw new ToolError('Belum ada folder pencarian yang diizinkan. Atur di Pengaturan.')
    }

    const perDir = await Promise.all(
      dirs.map((dir) =>
        runFile('mdfind', ['-onlyin', dir, '-name', query], { timeoutMs: 10_000 })
          .then(({ stdout }) => stdout.split('\n').filter(Boolean))
          .catch(() => [] as string[])
      )
    )

    const unique = [...new Set(perDir.flat())].filter((path) => !isExcluded(path))
    const found = unique.slice(0, limit ?? MAX_RESULTS)
    if (found.length === 0) return `Tidak ada file dengan nama "${query}" di folder yang diizinkan.`
    return `Ditemukan ${found.length} file:\n${found.join('\n')}`
  }
})
