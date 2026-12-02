import { z } from 'zod'
import type { FunctionDeclaration } from '@google/genai'

/** Error whose message is safe to show to the user as-is. */
export class ToolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ToolError'
  }
}

export type ToolResult = { ok: true; message: string } | { ok: false; message: string }

export interface ToolDefinition<S extends z.ZodType> {
  name: string
  description: string
  schema: S
  requiresConfirmation?: boolean
  handler: (args: z.output<S>) => Promise<string>
}

export interface Tool {
  name: string
  requiresConfirmation: boolean
  declaration: FunctionDeclaration
  /** Validates untrusted arguments with the tool's Zod schema, then runs the handler. */
  execute: (rawArgs: unknown) => Promise<ToolResult>
}

function toParametersJsonSchema(schema: z.ZodType): Record<string, unknown> {
  // `io: 'input'` describes what the model must send (before transforms run).
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<
    string,
    unknown
  >
  delete json.$schema
  return json
}

export function defineTool<S extends z.ZodType>(def: ToolDefinition<S>): Tool {
  return {
    name: def.name,
    requiresConfirmation: def.requiresConfirmation ?? false,
    declaration: {
      name: def.name,
      description: def.description,
      parametersJsonSchema: toParametersJsonSchema(def.schema)
    },
    execute: async (rawArgs) => {
      const parsed = def.schema.safeParse(rawArgs ?? {})
      if (!parsed.success) {
        return {
          ok: false,
          message: `Argumen tidak valid untuk ${def.name}: ${z.prettifyError(parsed.error)}`
        }
      }
      try {
        return { ok: true, message: await def.handler(parsed.data) }
      } catch (err) {
        if (err instanceof ToolError) return { ok: false, message: err.message }
        console.error(`[tool:${def.name}] unexpected error:`, (err as Error)?.name ?? 'unknown')
        return { ok: false, message: `Gagal menjalankan ${def.name}.` }
      }
    }
  }
}
