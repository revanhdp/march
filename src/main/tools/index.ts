import type { FunctionDeclaration } from '@google/genai'
import type { Tool, ToolResult } from './types'
import { openApp } from './open_app'
import { openInEditor } from './open_in_editor'
import { openUrl } from './open_url'

export type { Tool, ToolResult } from './types'

const tools: readonly Tool[] = [openApp, openInEditor, openUrl]

const registry = new Map(tools.map((tool) => [tool.name, tool]))

export const functionDeclarations: FunctionDeclaration[] = tools.map((tool) => tool.declaration)

export async function runTool(name: string | undefined, args: unknown): Promise<ToolResult> {
  const tool = name ? registry.get(name) : undefined
  if (!tool) {
    const label = (name ?? '').slice(0, 64) || '(tanpa nama)'
    return { ok: false, message: `Tool "${label}" tidak dikenal.` }
  }
  return tool.execute(args)
}
