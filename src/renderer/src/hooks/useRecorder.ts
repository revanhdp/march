import { useCallback, useEffect, useRef, useState } from 'react'
import { concatFloat32, encodeWav } from '../lib/wav'

const TARGET_SAMPLE_RATE = 16_000
const MAX_RECORDING_MS = 30_000
const SILENCE_AFTER_SPEECH_MS = 1_500
const SPEECH_RMS_THRESHOLD = 0.015
const MIN_SPEECH_MS = 300

interface Session {
  stream: MediaStream
  context: AudioContext
  processor: ScriptProcessorNode
  source: MediaStreamAudioSourceNode
  chunks: Float32Array[]
  startedAt: number
  speechMs: number
  lastVoiceAt: number
  heardSpeech: boolean
  timeout: number
}

export type RecorderState = 'idle' | 'recording'

interface Options {
  /** Called with a WAV file when a recording with speech finishes. */
  onAudio: (wav: Uint8Array) => void
  /** Called when nothing usable was recorded or the microphone failed. */
  onProblem: (message: string) => void
}

/** Records microphone audio as 16 kHz mono WAV. Stops on silence, on a time limit, or when hidden. */
export function useRecorder({ onAudio, onProblem }: Options): {
  state: RecorderState
  start: () => Promise<void>
  stop: () => void
  cancel: () => void
} {
  const [state, setState] = useState<RecorderState>('idle')
  const sessionRef = useRef<Session | null>(null)
  const callbacks = useRef({ onAudio, onProblem })

  useEffect(() => {
    callbacks.current = { onAudio, onProblem }
  }, [onAudio, onProblem])

  const teardown = useCallback((): Session | null => {
    const session = sessionRef.current
    if (!session) return null
    sessionRef.current = null
    window.clearTimeout(session.timeout)
    session.processor.onaudioprocess = null
    session.processor.disconnect()
    session.source.disconnect()
    session.stream.getTracks().forEach((track) => track.stop())
    void session.context.close()
    setState('idle')
    return session
  }, [])

  const stop = useCallback((): void => {
    const session = teardown()
    if (!session) return
    if (!session.heardSpeech || session.speechMs < MIN_SPEECH_MS) {
      callbacks.current.onProblem('Tidak terdengar suara. Coba lagi.')
      return
    }
    const samples = concatFloat32(session.chunks)
    callbacks.current.onAudio(encodeWav(samples, session.context.sampleRate))
  }, [teardown])

  const cancel = useCallback((): void => {
    teardown()
  }, [teardown])

  const start = useCallback(async (): Promise<void> => {
    if (sessionRef.current) return
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
      })
    } catch {
      callbacks.current.onProblem(
        'Mikrofon tidak bisa diakses. Cek izin di System Settings → Privacy & Security → Microphone.'
      )
      return
    }

    const context = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE })
    const source = context.createMediaStreamSource(stream)
    const processor = context.createScriptProcessor(4096, 1, 1)
    const now = performance.now()
    const session: Session = {
      stream,
      context,
      processor,
      source,
      chunks: [],
      startedAt: now,
      speechMs: 0,
      lastVoiceAt: now,
      heardSpeech: false,
      timeout: window.setTimeout(stop, MAX_RECORDING_MS)
    }

    processor.onaudioprocess = (event): void => {
      const input = event.inputBuffer.getChannelData(0)
      session.chunks.push(new Float32Array(input))

      let sum = 0
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i]
      const rms = Math.sqrt(sum / input.length)
      const at = performance.now()
      if (rms > SPEECH_RMS_THRESHOLD) {
        session.heardSpeech = true
        session.lastVoiceAt = at
        session.speechMs += (input.length / context.sampleRate) * 1000
      } else if (session.heardSpeech && at - session.lastVoiceAt > SILENCE_AFTER_SPEECH_MS) {
        stop()
      }
    }

    source.connect(processor)
    processor.connect(context.destination) // required for onaudioprocess to fire; output is silent
    sessionRef.current = session
    setState('recording')
  }, [stop])

  // Never keep the microphone open while the overlay is hidden or unmounted.
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') cancel()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      cancel()
    }
  }, [cancel])

  return { state, start, stop, cancel }
}
