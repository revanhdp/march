import type { FunctionDeclaration } from '@google/genai'
import type { BaseToolContext, ExecuteOptions, Tool, ToolContext, ToolResult } from './types'
import { openApp } from './open_app'
import { openInEditor } from './open_in_editor'
import { openUrl } from './open_url'
import { openFile } from './open_file'
import { searchFiles } from './search_files'
import { listProjects } from './list_projects'
import { addProjectAlias } from './add_project_alias'
import { quitApp } from './quit_app'
import { runApplescript } from './run_applescript'
import { runWorkflow } from './run_workflow'

export type { Tool, ToolResult, BaseToolContext, ToolStore, ConfirmationRequest } from './types'

const tools: readonly Tool[] = [
  openApp,
  openInEditor,
  openUrl,
  openFile,
  searchFiles,
  listProjects,
  addProjectAlias,
  quitApp,
  runApplescript,
  runWorkflow
]

const registry = new Map(tools.map((tool) => [tool.name, tool]))

export const functionDeclarations: FunctionDeclaration[] = tools.map((tool) => tool.declaration)

export async function runTool(
  name: string | undefined,
  args: unknown,
  base: BaseToolContext,
  options?: ExecuteOptions
): Promise<ToolResult> {
  const tool = name ? registry.get(name) : undefined
  if (!tool) {
    const label = (name ?? '').slice(0, 64) || '(tanpa nama)'
    return { ok: false, message: `Tool "${label}" tidak dikenal.` }
  }
  const ctx: ToolContext = {
    ...base,
    runStep: (stepName, stepArgs, stepOptions) => runTool(stepName, stepArgs, base, stepOptions)
  }
  return tool.execute(args, ctx, options)
}
