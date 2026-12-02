import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { isSafeArg, runFile } from './exec'

export const schema = z.object({
  app: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[\p{L}\p{N} ._+&()-]+$/u, 'Nama aplikasi mengandung karakter yang tidak diizinkan.')
    .refine(isSafeArg, 'Nama aplikasi tidak boleh diawali "-".')
    .describe('Nama aplikasi macOS yang akan ditutup, mis. "Slack".')
})

export const quitApp = defineTool({
  name: 'quit_app',
  description: 'Menutup (quit) aplikasi macOS yang sedang berjalan. Meminta konfirmasi pengguna.',
  schema,
  confirmation: ({ app }) => ({ title: `Tutup ${app}?`, detail: `Aplikasi ${app} akan di-quit.` }),
  handler: async ({ app }) => {
    try {
      // The app name travels as argv, never interpolated into the script text.
      await runFile('osascript', [
        '-e',
        'on run argv',
        '-e',
        'tell application (item 1 of argv) to quit',
        '-e',
        'end run',
        app
      ])
    } catch {
      throw new ToolError(`Gagal menutup ${app}. Mungkin aplikasinya tidak sedang berjalan.`)
    }
    return `Menutup ${app}.`
  }
})
