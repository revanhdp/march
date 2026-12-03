import { stat } from 'node:fs/promises'
import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { isSafeArg, runFile } from './exec'
import { findFoldersByName, resolveAliasOrPath } from './paths'

export const DEFAULT_EDITOR = 'Visual Studio Code'

export const schema = z.object({
  path: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .describe(
      'Nama alias proyek, nama folder proyek saja (mis. "clean-porto", dicari otomatis di folder yang diizinkan), atau path absolut file/folder. Path boleh diawali "~".'
    ),
  editor: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(isSafeArg, 'Nama editor tidak boleh diawali "-" atau berisi karakter kontrol.')
    .optional()
    .describe(
      'Nama aplikasi editor macOS persis seperti yang disebut pengguna (mis. "Antigravity"); jangan menambah kata seperti "IDE" kecuali disebut. Kosongkan untuk memakai editor default pengguna.'
    )
})

export const openInEditor = defineTool({
  name: 'open_in_editor',
  description:
    'Membuka file atau folder proyek di aplikasi editor kode. Bisa memakai alias proyek sebagai path.',
  schema,
  handler: async ({ path, editor }, ctx) => {
    let resolved = resolveAliasOrPath(path, ctx.store.getAliases())
    if (!resolved) {
      // Not an alias or absolute path: treat it as a project folder name.
      const matches = await findFoldersByName(path, ctx.store.getAllowedDirs())
      if (matches.length === 1) resolved = matches[0]
      else if (matches.length > 1) {
        throw new ToolError(
          `Ada ${matches.length} folder bernama "${path}":\n${matches.slice(0, 5).join('\n')}\nSebutkan path lengkapnya.`
        )
      }
    }
    if (!resolved) {
      throw new ToolError(
        `Folder "${path}" tidak ditemukan di folder yang diizinkan. Beri path lengkap, nama alias, atau atur folder di Pengaturan.`
      )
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
