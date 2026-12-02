import { z } from 'zod'
import { defineTool, ToolError } from './types'
import { findWorkflow, type WorkflowStep } from './workflows'

export const schema = z.object({
  name: z.string().trim().min(1).max(60).describe('Nama workflow, mis. "mode fokus".')
})

function describeStep(step: WorkflowStep): string {
  const args = Object.values(step.args)
    .map((v) => String(v))
    .join(', ')
  return `${step.tool}${args ? ` (${args})` : ''}`
}

export const runWorkflow = defineTool({
  name: 'run_workflow',
  description:
    'Menjalankan workflow buatan pengguna: rangkaian langkah dari tool yang sudah ada. Meminta konfirmasi sekali untuk seluruh langkah.',
  schema,
  confirmation: ({ name }) => ({
    title: `Jalankan workflow "${name}"?`,
    detail: 'Semua langkah akan dijalankan berurutan.'
  }),
  handler: async ({ name }, ctx) => {
    const workflow = findWorkflow(ctx.store.getWorkflows(), name)
    if (!workflow) {
      const known = Object.keys(ctx.store.getWorkflows()).join(', ') || '(belum ada)'
      throw new ToolError(`Workflow "${name}" tidak ditemukan. Yang tersedia: ${known}.`)
    }

    const done: string[] = []
    for (const [index, step] of workflow.steps.entries()) {
      const result = await ctx.runStep(step.tool, step.args, { approved: true })
      if (!result.ok) {
        throw new ToolError(
          `Workflow "${workflow.name}" berhenti di langkah ${index + 1} (${describeStep(step)}): ${result.message}`
        )
      }
      done.push(result.message)
    }
    return `Workflow "${workflow.name}" selesai (${done.length} langkah):\n${done.join('\n')}`
  }
})
