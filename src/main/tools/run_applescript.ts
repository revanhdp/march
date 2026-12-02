import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { runFile } from './exec'

const TEMPLATES = ['set_volume', 'mute', 'unmute', 'dnd_on', 'dnd_off'] as const

/** Names of Shortcuts the user creates once in the Shortcuts app to toggle a Focus mode. */
export const DND_SHORTCUTS = { dnd_on: 'Jarvis DND On', dnd_off: 'Jarvis DND Off' } as const

export const schema = z
  .object({
    template: z.enum(TEMPLATES).describe('Template aksi yang tersedia.'),
    value: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe('Level volume 0-100. Hanya untuk template set_volume.')
  })
  .refine((a) => a.template !== 'set_volume' || a.value !== undefined, {
    message: 'set_volume membutuhkan "value" (0-100).',
    path: ['value']
  })

export const runApplescript = defineTool({
  name: 'run_applescript',
  description:
    'Menjalankan template aksi sistem yang sudah ditentukan (bukan script bebas): set_volume (0-100), mute, unmute, dnd_on, dnd_off.',
  schema,
  handler: async ({ template, value }) => {
    switch (template) {
      case 'set_volume':
        await runFile('osascript', ['-e', `set volume output volume ${value}`])
        return `Volume diatur ke ${value}.`
      case 'mute':
        await runFile('osascript', ['-e', 'set volume output muted true'])
        return 'Suara dimatikan.'
      case 'unmute':
        await runFile('osascript', ['-e', 'set volume output muted false'])
        return 'Suara dinyalakan.'
      case 'dnd_on':
      case 'dnd_off': {
        const name = DND_SHORTCUTS[template]
        try {
          await runFile('shortcuts', ['run', name])
        } catch {
          throw new ToolError(
            `Shortcut "${name}" belum dibuat di aplikasi Shortcuts, jadi Jangan Ganggu tidak bisa diatur.`
          )
        }
        return template === 'dnd_on' ? 'Jangan Ganggu dinyalakan.' : 'Jangan Ganggu dimatikan.'
      }
    }
  }
})
