import { z } from 'zod'
import { defineTool } from './types'

export const listProjects = defineTool({
  name: 'list_projects',
  description: 'Menampilkan daftar alias proyek milik pengguna beserta path-nya.',
  schema: z.object({}),
  handler: async (_args, ctx) => {
    const entries = Object.entries(ctx.store.getAliases())
    if (entries.length === 0) return 'Belum ada alias proyek.'
    return entries.map(([name, path]) => `${name} → ${path}`).join('\n')
  }
})
