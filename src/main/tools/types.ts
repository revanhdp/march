import { z } from 'zod'
import type { FunctionDeclaration } from '@google/genai'
import type { Workflows } from './workflows'

/** Error whose message is safe to show to the user as-is. */
export class ToolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ToolError'
  }
}

export type ToolResult =
  { ok: true; message: string } | { ok: false; message: string; denied?: boolean }

export interface Preferences {
  defaultEditor: string
  favoriteBrowser: string
}

/** Persistent data the tools may read. Implemented by the main process store. */
export interface ToolStore {
  getAliases(): Record<string, string>
  setAlias(name: string, path: string): void
  getPreferences(): Preferences
  getAllowedDirs(): string[]
  getWorkflows(): Workflows
}

export interface ConfirmationRequest {
  title: string
  detail: string
}

export interface ExecuteOptions {
  /** The caller already obtained the user's approval (used for workflow steps). */
  approved?: boolean
}

export interface BaseToolContext {
  store: ToolStore
  /** Asks the user to allow or deny an action. Resolves false on deny or timeout. */
  confirm(request: ConfirmationRequest): Promise<boolean>
}

export interface ToolContext extends BaseToolContext {
  runStep(name: string, args: unknown, options?: ExecuteOptions): Promise<ToolResult>
}

export interface ToolDefinition<S extends z.ZodType> {
  name: string
  description: string
  schema: S
  /** Present for destructive or outward-facing tools: the user must approve first. */
  confirmation?: (args: z.output<S>) => ConfirmationRequest
  handler: (args: z.output<S>, ctx: ToolContext) => Promise<string>
}

export interface Tool {
  name: string
  requiresConfirmation: boolean
  declaration: FunctionDeclaration
  /** Validates untrusted arguments with the tool's Zod schema, then runs the handler. */
  execute: (rawArgs: unknown, ctx: ToolContext, options?: ExecuteOptions) => Promise<ToolResult>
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
    requiresConfirmation: def.confirmation !== undefined,
    declaration: {
      name: def.name,
      description: def.description,
      parametersJsonSchema: toParametersJsonSchema(def.schema)
    },
    execute: async (rawArgs, ctx, options) => {
      const parsed = def.schema.safeParse(rawArgs ?? {})
      if (!parsed.success) {
        return {
          ok: false,
          message: `Argumen tidak valid untuk ${def.name}: ${z.prettifyError(parsed.error)}`
        }
      }
      try {
        if (def.confirmation && !options?.approved) {
          const allowed = await ctx.confirm(def.confirmation(parsed.data))
          if (!allowed) {
            return { ok: false, denied: true, message: 'Dibatalkan: pengguna menolak aksi ini.' }
          }
        }
        return { ok: true, message: await def.handler(parsed.data, ctx) }
      } catch (err) {
        if (err instanceof ToolError) return { ok: false, message: err.message }
        console.error(`[tool:${def.name}] unexpected error:`, (err as Error)?.name ?? 'unknown')
        return { ok: false, message: `Gagal menjalankan ${def.name}.` }
      }
    }
  }
}
