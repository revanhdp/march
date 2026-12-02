import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

function App(): React.JSX.Element {
  const [input, setInput] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return window.jarvis.onFocus(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
  }, [])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') window.jarvis.hide()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const submit = async (): Promise<void> => {
    const text = input.trim()
    if (!text || busy) return
    setBusy(true)
    setReply(null)
    try {
      setReply(await window.jarvis.run(text))
      setInput('')
    } catch {
      setReply('Terjadi kesalahan. Coba lagi.')
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submit()
    }
  }

  return (
    <div className="h-screen p-2">
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-neutral-900/95 text-neutral-100 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="text-lg text-sky-400" aria-hidden>
            ◆
          </span>
          <input
            ref={inputRef}
            autoFocus
            value={input}
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Perintahkan Jarvis…"
            spellCheck={false}
            className="flex-1 bg-transparent text-lg outline-none placeholder:text-neutral-500 disabled:opacity-60"
          />
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
          {busy ? (
            <span className="animate-pulse text-neutral-400">Berpikir...</span>
          ) : reply ? (
            <span className="text-neutral-200">{reply}</span>
          ) : (
            <span className="text-neutral-500">Enter untuk kirim · Esc untuk tutup</span>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
