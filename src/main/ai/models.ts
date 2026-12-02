/** Pinned low-cost model. The `*-latest` aliases also work but their target can change. */
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

export const MODEL_CHOICES = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-flash-lite-latest',
  'gemini-flash-latest'
] as const
