import { useEffect, useRef, useState } from 'react'
import { canPlayMp3, request, speechTimeout, type Cue, type QuestionAudio, type Speech } from './api'
import { startPartialSpeech } from './partialSpeech'
import { BrowserSpeech, browserTrack } from './browserSpeech'
import { hosted, mediaUrl } from './hosting'

type Input = 'audio' | 'video'

/** The streams are independent so either device can be used without the other. */
export function useDevice(kind: Input, notify: (message: string) => void) {
  const [stream, setStream] = useState<MediaStream>()
  const [pending, setPending] = useState(false)
  const [selected, setSelected] = useState('')
  const current = useRef<MediaStream | undefined>(undefined)
  const token = useRef(0)
  const name = kind === 'audio' ? 'microphone' : 'camera'

  function stop() {
    token.current++
    current.current?.getTracks().forEach(track => track.stop())
    current.current = undefined
    setStream(undefined)
    setPending(false)
  }

  async function enable(id = selected) {
    stop()
    const generation = token.current
    setPending(true)
    const defaults = kind === 'audio'
      ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      : { width: { ideal: 1280 }, height: { ideal: 720 } }
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        [kind]: id ? { ...defaults, deviceId: { exact: id } } : defaults,
      })
      if (generation !== token.current) {
        media.getTracks().forEach(track => track.stop())
        return
      }
      const track = media.getTracks()[0]
      track.onended = () => {
        if (current.current !== media) return
        stop()
        notify('Your ' + name + ' disconnected. Check the device and try again.')
      }
      current.current = media
      setStream(media)
      setSelected(track.getSettings().deviceId ?? '')
      notify('')
    } catch (error) {
      if (generation !== token.current) return
      setSelected('')
      const denied = error instanceof DOMException && error.name === 'NotAllowedError'
      notify(denied ? 'Allow ' + name + ' access in your browser, then try again.'
        : 'Could not start your ' + name + '. Check that it is connected and available.')
    } finally {
      if (generation === token.current) setPending(false)
    }
  }

  useEffect(() => {
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [])

  return {
    stream, pending, selected, stop,
    toggle: () => stream || pending ? stop() : void enable(),
    select: (id: string) => {
      setSelected(id)
      if (stream || pending) void enable(id)
    },
  }
}

export type Device = ReturnType<typeof useDevice>

/** The same playback clock drives the sound, speech indicator and lip positions. */
export class Speaker {
  private browser = new BrowserSpeech()
  private context?: AudioContext
  private source?: AudioBufferSourceNode
  private generation = 0
  private startTime = 0
  private playhead = 0
  private drainTimer?: number
  private previous?: { text: string; value: Speech; cartesia: boolean }
  private phrases = new Map<string,Speech>()
  cues: Cue[] = []

  // These fixed, non-personal Cartesia clips include the original lip timings.
  // Download in the background, never block joining or grading on the cache.
  async preparePhrases(signal:AbortSignal) {
    if (this.phrases.size) return
    try {
      const response = await fetch(mediaUrl('conversation.json'), {signal})
      if (!response.ok) return
      const clips:Record<string,Speech> = await response.json()
      if (!signal.aborted) this.phrases = new Map(Object.entries(clips))
    } catch {
      // Regular questions and reminders can still use the speech service.
    }
  }

  hasPhrase(text:string) {
    return this.phrases.has(text)
  }

  unlock() {
    this.context ??= new AudioContext()
    void this.context.resume()
    return this.context
  }

  get time() {
    const deviceTime = this.browser.time
    if (deviceTime >= 0) return deviceTime
    if (!this.source || !this.context) return -1
    // currentTime is the render head. The device may still be buffering that audio.
    const stamp = this.context.getOutputTimestamp?.()
    const latency = (this.context.outputLatency ?? 0) + (this.context.baseLatency ?? 0)
    let clock = this.context.currentTime - Math.min(.5, latency)
    if (stamp?.contextTime && stamp.performanceTime) {
      const elapsed = (performance.now() - stamp.performanceTime) / 1000
      if (elapsed > -.1 && elapsed < .1) clock = Math.min(this.context.currentTime, stamp.contextTime + elapsed)
    }
    this.playhead = Math.max(this.playhead, clock - this.startTime)
    return this.playhead
  }

  stop() {
    this.generation++
    this.browser.stop()
    window.clearTimeout(this.drainTimer)
    this.source?.stop()
    this.source = undefined
    this.cues = []
  }

  dispose() {
    this.stop()
    this.previous = undefined
    void this.context?.close()
    this.context = undefined
  }

  async speak(text: string, playing: () => void, ended: () => void, cartesia = false, opening?:Promise<void>, audio?:QuestionAudio) {
    const clip = cartesia && !audio ? this.phrases.get(text) : undefined
    const replay = !audio && this.previous?.text === text && this.previous.cartesia === cartesia ? this.previous.value : undefined
    // Start loading a new follow-up immediately. A short acknowledgment may
    // still be finishing when a fast model returns. Never cut it mid-word.
    const inFlight = hosted && cartesia && !clip && !replay
      ? audio ?? request<Speech>('speech', {text,cartesia,compact:canPlayMp3()},
          AbortSignal.timeout(speechTimeout)).catch(() => null)
      : undefined
    if (hosted && cartesia && this.source?.buffer && this.previous && this.hasPhrase(this.previous.text)) {
      const before = this.generation
      const remaining = Math.min(950, (this.source.buffer.duration - this.time)*1000)
      if (remaining > 0) await new Promise(resolve => window.setTimeout(resolve,remaining))
      if (this.generation !== before) return
    }
    this.stop()
    const gen = this.generation
    const deviceVoice = async () => {
      if (opening) await opening
      if (gen !== this.generation) return
      const completed = await this.browser.play(text, cues => {
        this.cues = cues
        playing()
      })
      if (gen !== this.generation) return
      this.cues = []
      if (completed) ended()
      return 'browser' as const
    }
    if (hosted && !cartesia) return deviceVoice()
    const context = this.unlock()
    let value: Speech
    let buffer: AudioBuffer
    try {
      const speech = clip ?? replay ?? await (inFlight ?? request<Speech>('speech', {text,cartesia}))
      if (!speech) throw new Error('Voice service unavailable')
      value = speech
      if (gen !== this.generation) return
      const data = Uint8Array.from(atob('mp3' in value ? value.mp3 : value.wav), char => char.charCodeAt(0))
      buffer = await context.decodeAudioData(data.buffer)
      // Speech download and decoding can overlap the first meeting paint.
      if (opening) await opening
      if (context.state !== 'running') throw new Error('Audio playback is blocked.')
    } catch (err) {
      if (gen !== this.generation) return
      this.previous = undefined
      if (hosted) return deviceVoice()
      throw err
    }
    if (gen !== this.generation) return
    this.previous = cartesia && value.engine !== 'cartesia' ? undefined : { text, value, cartesia }
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    this.cues = value.cues
    if (hosted && !this.cues.length) {
      const track = browserTrack(text)
      const factor = buffer.duration / track.duration
      this.cues = track.cues.map(cue => ({...cue, t: cue.t*factor, end: cue.end*factor}))
    }
    this.source = source
    source.onended = () => {
      if (gen !== this.generation) return
      // Keep the final animation on screen and the mic idle until buffered audio plays.
      const remaining = Math.min(.5, Math.max(0, buffer.duration - this.time))
      this.drainTimer = window.setTimeout(() => {
        if (gen !== this.generation) return
        this.source = undefined
        this.cues = []
        ended()
      }, remaining * 1000)
    }
    this.playhead = 0
    this.startTime = context.currentTime
    source.start()
    playing()
    return value.engine
  }
}

const END_OF_ANSWER_MS = 1600
const VOICE_SAMPLES = 3 // About 210 ms. Accept brief replies without sending a single click.

/** Only capture while it is the student's turn. Silence before the first word never advances the call. */
export function captureAnswer(
  context: AudioContext, stream: MediaStream, automatic: boolean,
  onReady: (blob: Blob) => void, onVoice: (talking: boolean) => void, onError: () => void,
  onPhrase: (text: string) => void, cartesia = false,
) {
  // A speech bitrate keeps the complete answer small on a slow uplink.
  const recorder = new MediaRecorder(stream, hosted ? {audioBitsPerSecond:32000} : undefined)
  const chunks: Blob[] = []
  const input = context.createMediaStreamSource(stream)
  const analyser = context.createAnalyser()
  analyser.fftSize = 1024
  const waveform = new Float32Array(analyser.fftSize)
  const start = performance.now()
  let lastVoice = 0
  let voiced = 0
  let active = true
  let sending = false
  let samples = 0
  let noise = 0
  let timer: number
  let partial: ReturnType<typeof startPartialSpeech> | undefined

  function release() {
    partial?.stop()
    window.clearInterval(timer)
    input.disconnect()
    analyser.disconnect()
  }
  function stop(send: boolean) {
    if (!send) active = false
    if (sending) return
    sending = send
    release()
    if (recorder.state !== 'inactive') recorder.stop()
  }
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
  recorder.onstop = () => {
    release()
    if (!active) return
    if (sending && chunks.length) onReady(new Blob(chunks, { type: recorder.mimeType }))
    else onError()
  }
  recorder.onerror = () => {
    if (!active) return
    stop(false)
    onError()
  }
  recorder.start(1000)
  input.connect(analyser)
  partial = startPartialSpeech(context,stream,onPhrase,cartesia)
  timer = window.setInterval(() => {
    const now = performance.now()
    analyser.getFloatTimeDomainData(waveform)
    let energy = 0
    for (const sample of waveform) energy += sample * sample
    const volume = Math.sqrt(energy / waveform.length)
    if (samples++ < 6) noise += Math.min(volume, .012) / 6
    const speech = volume > Math.max(.012, noise * 2.3)
    partial.tick(now, speech)
    if (speech) {
      // Discard separated bursts of background noise before an automatic answer.
      if (automatic && voiced < VOICE_SAMPLES && now - lastVoice > 350) voiced = 0
      voiced++
      lastVoice = now
    }
    onVoice(lastVoice > 0 && now - lastVoice < 350)
    if (automatic && voiced >= VOICE_SAMPLES && now - lastVoice >= END_OF_ANSWER_MS) stop(true)
    else if (now - start > 174000) {
      if (voiced >= 2) stop(true)
      else {
        stop(false)
        onError()
      }
    }
  }, 70)
  return { cancel: () => stop(false), submit: () => stop(true), hasVoice: () => voiced >= 2,
    hasAnswer: () => voiced >= (automatic ? VOICE_SAMPLES : 2) }
}
