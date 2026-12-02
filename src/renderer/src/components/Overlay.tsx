import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ConfirmRequest, ReplyLine } from '../../../shared/types'
import { useRecorder } from '../hooks/useRecorder'
import { GearIcon, MicIcon, SparkIcon, SpinnerIcon, StopIcon, WarningIcon } from './icons'

function Kbd({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <kbd className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-sans text-[11px] leading-none text-neutral-300">
      {children}
    </kbd>
  )
}

const errorLine = (text: string): ReplyLine[] => [{ text, isError: true }]

function Overlay(): React.JSX.Element {
  const [input, setInput] = useState('')
  const [lines, setLines] = useState<ReplyLine[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const denyRef = useRef<HTMLButtonElement>(null)

  const submit = useCallback(async (raw: string): Promise<void> => {
    const text = raw.trim()
    if (!text) return
    setBusy(true)
    setLines(null)
    try {
      const result = await window.jarvis.run(text)
      setLines(result.lines)
      setInput('')
    } catch {
      setLines(errorLine('Terjadi kesalahan. Coba lagi.'))
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }, [])

  const handleAudio = useCallback(
    async (wav: Uint8Array): Promise<void> => {
      setTranscribing(true)
      setLines(null)
      try {
        const result = await window.jarvis.transcribe(wav)
        if (!result.ok) {
          setLines(errorLine(result.error))
        } else if (!result.text) {
          setLines(errorLine('Tidak terdengar suara. Coba lagi.'))
        } else {
          setInput(result.text)
          setTranscribing(false)
          await submit(result.text)
        }
      } catch {
        setLines(errorLine('Gagal mengubah suara menjadi teks.'))
      } finally {
        setTranscribing(false)
      }
    },
    [submit]
  )

  const recorder = useRecorder({
    onAudio: (wav) => void handleAudio(wav),
    onProblem: (message) => setLines(errorLine(message))
  })
  const recording = recorder.state === 'recording'

  const toggleMic = async (): Promise<void> => {
    if (recording) {
      recorder.stop()
      return
    }
    if (busy || transcribing) return
    setLines(null)
    if (!(await window.jarvis.requestMic())) {
      setLines(
        errorLine(
          'Izin mikrofon belum diberikan. Buka System Settings → Privacy & Security → Microphone.'
        )
      )
      return
    }
    await recorder.start()
  }

  const answer = useCallback(
    (allowed: boolean): void => {
      if (!confirm) return
      window.jarvis.answerConfirm(confirm.id, allowed)
      setConfirm(null)
      inputRef.current?.focus()
    },
    [confirm]
  )

  useEffect(() => {
    return window.jarvis.onFocus(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
  }, [])

  useEffect(() => {
    return window.jarvis.onConfirm((request) => {
      setConfirm(request)
      window.setTimeout(() => denyRef.current?.focus(), 0)
    })
  }, [])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      if (confirm) answer(false)
      else if (recording) recorder.cancel()
      else window.jarvis.hide()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirm, recording, recorder, answer])

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submit(input)
    }
  }

  const working = busy || transcribing
  const inputDisabled = working || recording

  return (
    <div className="h-screen p-2">
      <div
        aria-busy={working}
        className="flex h-full flex-col overflow-hidden rounded-2xl bg-gradient-to-b from-neutral-800/95 to-neutral-900/95 text-neutral-100 shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/10 transition-shadow duration-200 ring-inset focus-within:ring-sky-400/40"
      >
        <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
          {working ? (
            <SpinnerIcon className="size-5 shrink-0 animate-spin text-sky-400 motion-reduce:animate-none" />
          ) : (
            <SparkIcon className="size-5 shrink-0 text-sky-400" />
          )}
          <input
            ref={inputRef}
            autoFocus
            value={input}
            disabled={inputDisabled}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={recording ? 'Mendengarkan…' : 'Mau Jarvis ngerjain apa?'}
            aria-label="Perintah untuk Jarvis"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-xl font-light tracking-tight text-neutral-50 caret-sky-400 outline-none placeholder:text-neutral-500 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => void toggleMic()}
            disabled={working || confirm !== null}
            aria-label={recording ? 'Berhenti merekam' : 'Mulai merekam suara'}
            aria-pressed={recording}
            className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sky-400/60 focus-visible:outline-none disabled:opacity-40 ${
              recording
                ? 'animate-pulse bg-red-500/90 text-white motion-reduce:animate-none'
                : 'bg-white/[0.07] text-neutral-300 hover:bg-white/[0.14] hover:text-white'
            }`}
          >
            {recording ? <StopIcon className="size-3.5" /> : <MicIcon className="size-4" />}
          </button>
        </div>

        <div className="mx-4 h-px bg-white/[0.08]" />

        <div
          role="status"
          aria-live="polite"
          className="min-h-0 flex-1 overflow-y-auto px-4 py-2.5 text-[13px] leading-relaxed"
        >
          {confirm ? (
            <div className="animate-rise motion-reduce:animate-none">
              <p className="font-medium text-amber-300">{confirm.title}</p>
              <p className="mt-0.5 break-words text-neutral-300">{confirm.detail}</p>
              <div className="mt-2 flex gap-2">
                <button
                  ref={denyRef}
                  type="button"
                  onClick={() => answer(false)}
                  className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1 text-neutral-200 hover:bg-white/[0.12] focus-visible:ring-2 focus-visible:ring-sky-400/60 focus-visible:outline-none"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={() => answer(true)}
                  className="rounded-lg bg-sky-500 px-3 py-1 font-medium text-white hover:bg-sky-400 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:outline-none"
                >
                  Izinkan
                </button>
              </div>
            </div>
          ) : recording ? (
            <p className="animate-pulse text-red-300 motion-reduce:animate-none">
              Mendengarkan… berhenti otomatis saat Anda diam.
            </p>
          ) : transcribing ? (
            <p className="animate-pulse text-neutral-400 motion-reduce:animate-none">
              Mengubah suara menjadi teks…
            </p>
          ) : busy ? (
            <p className="animate-pulse text-neutral-400 motion-reduce:animate-none">Berpikir…</p>
          ) : lines && lines.length > 0 ? (
            <ul className="animate-rise space-y-1.5 motion-reduce:animate-none">
              {lines.map((line, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-2 ${line.isError ? 'text-amber-300' : 'text-neutral-200'}`}
                >
                  {line.isError && <WarningIcon className="mt-0.5 size-3.5 shrink-0" />}
                  <span className="min-w-0 break-words whitespace-pre-wrap">{line.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-neutral-500">
              Coba: &ldquo;buka Safari&rdquo;, &ldquo;cari file proposal lalu buka&rdquo;, atau
              tekan mikrofon untuk bicara
            </p>
          )}
        </div>

        <div className="flex items-center justify-between px-4 pb-2.5 text-[11px] text-neutral-500">
          <button
            type="button"
            onClick={() => window.jarvis.openSettings()}
            aria-label="Buka pengaturan"
            className="flex items-center gap-1.5 rounded-md px-1 py-0.5 hover:text-neutral-300 focus-visible:ring-2 focus-visible:ring-sky-400/60 focus-visible:outline-none"
          >
            <GearIcon className="size-3.5" /> Pengaturan
          </button>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <Kbd>⏎</Kbd> kirim
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>esc</Kbd> {confirm ? 'tolak' : 'tutup'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Overlay
