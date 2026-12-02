import { z } from 'zod'

/** Tools a workflow step may call. Deliberately excludes run_workflow (no recursion). */
export const WORKFLOW_TOOLS = [
  'open_app',
  'quit_app',
  'open_url',
  'open_in_editor',
  'open_file',
  'run_applescript'
] as const

export const workflowStepSchema = z.object({
  tool: z.enum(WORKFLOW_TOOLS),
  args: z.record(z.string(), z.unknown()).default({})
})

export const workflowsSchema = z.record(
  z.string().trim().min(1).max(60),
  z.array(workflowStepSchema).min(1).max(20)
)

export type WorkflowStep = z.output<typeof workflowStepSchema>
export type Workflows = z.output<typeof workflowsSchema>

export const DEFAULT_WORKFLOWS: Workflows = {
  'mode fokus': [
    { tool: 'quit_app', args: { app: 'Slack' } },
    { tool: 'open_app', args: { app: 'Xcode' } }
  ]
}

export function findWorkflow(
  workflows: Workflows,
  name: string
): { name: string; steps: WorkflowStep[] } | null {
  const wanted = name.trim().toLowerCase()
  for (const [key, steps] of Object.entries(workflows)) {
    if (key.trim().toLowerCase() === wanted) return { name: key, steps }
  }
  return null
}
