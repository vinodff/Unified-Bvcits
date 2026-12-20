import { request, transcribePath, type Transcript } from './api.ts'

const RATE = 16_000
const MIN_INTERVAL_MS = 3000
const MAX_AGE_MS = 3500

/** Read a circular mono buffer in chronological order and average each output sample. */
function wav(samples: Float32Array, end: number, length: number, rate: number) {
  const ratio = rate / RATE
  const count = Math.floor(length / ratio)
  const data = new DataView(new ArrayBuffer(44 + count * 2))
  function tag(offset: number, text: string) {
    for (let i=0; i<text.length; i++) data.setUint8(offset+i, text.charCodeAt(i))
  }
  tag(0, 'RIFF')
  data.setUint32(4, data.byteLength-8, true)
  tag(8, 'WAVEfmt ')
  data.setUint32(16, 16, true)
  data.setUint16(20, 1, true)
  data.setUint16(22, 1, true)
  data.setUint32(24, RATE, true)
  data.setUint32(28, RATE*2, true)
  data.setUint16(32, 2, true)
  data.setUint16(34, 16, true)
  tag(36, 'data')
  data.setUint32(40, count * 2, true)
  const start = end + samples.length - length
  for (let i=0; i<count; i++) {
    const a = Math.round(i * ratio)
    const b = Math.round((i+1) * ratio)
    let sum = 0
    for (let j=a; j<b; j++) sum += samples[(start+j) % samples.length]
    const level = Math.max(-1, Math.min(1, sum / (b-a)))
    data.setInt16(44+i*2, Math.round(level * 32767), true)
  }
  return new Blob([data.buffer], {type: 'audio/wav'})
}

/**
 * Lightweight transcription for visual reactions only. The main recorder and its
 * complete transcript remain independent, even if partial recognition fails.
 */
export function startPartialSpeech(
  context: AudioContext, stream: MediaStream, onText: (text: string) => void,
  cartesia = false,
): {tick: (now: number, voice: boolean) => void; stop: () => void} {
  const disabled = {tick() {}, stop() {}}
  const rate = context.sampleRate
  if (rate < RATE) return disabled
  let input: MediaStreamAudioSourceNode | undefined
  let analyser: AnalyserNode
  try {
    analyser = context.createAnalyser()
    // Retain enough samples for a delayed 70 ms VAD tick without a worklet.
    analyser.fftSize = Math.min(32768, 2 ** Math.ceil(Math.log2(rate * .22)))
    input = context.createMediaStreamSource(stream)
    input.connect(analyser)
  } catch {
    input?.disconnect()
    return disabled
  }

  const scratch = new Float32Array(analyser.fftSize)
  const samples = new Float32Array(Math.ceil(rate * 5))
  let cursor = 0, length = 0, voiced = 0
  let lastSample = Math.round(context.currentTime * rate)
  let firstVoice = 0, lastVoice = -Infinity, lastRequest = -Infinity
  let active = true
  let pending: AbortController | undefined

  function clear() {
    cursor = length = voiced = 0
    lastVoice = -Infinity
    samples.fill(0)
    scratch.fill(0)
  }

  function stop() {
    if (!active) return
    active = false
    pending?.abort()
    input?.disconnect()
    analyser.disconnect()
    clear()
  }

  async function transcribe(blob: Blob) {
    const controller = new AbortController()
    pending = controller
    const started = performance.now()
    const timeout = setTimeout(() => controller.abort(), MAX_AGE_MS)
    try {
      const {text} = await request<Transcript>(transcribePath(cartesia,true), blob, controller.signal)
      if (!active || controller.signal.aborted || performance.now()-started > MAX_AGE_MS) return
      if (text.trim()) onText(text.trim())
    } catch {
      // Keep reacting to pauses and volume if the local recognizer is unavailable.
      if (!controller.signal.aborted) stop()
    } finally {
      clearTimeout(timeout)
      pending = undefined
    }
  }

  function tick(now: number, voice: boolean) {
    if (!active) return
    const current = Math.round(context.currentTime * rate)
    const elapsed = current - lastSample
    lastSample = current
    if (elapsed <= 0) return
    // Never splice across missing audio (e.g. a background tab) or separate answers.
    if (length && (elapsed > scratch.length || now-lastVoice > 850)) clear()
    if (voice) {
      // A late result may inform a pause but must not describe the next phrase.
      if (lastVoice === -Infinity) pending?.abort()
      if (!voiced) firstVoice = now
      voiced++
      lastVoice = now
    }
    if (now-lastVoice > 450) return
    analyser.getFloatTimeDomainData(scratch)
    const n = length ? elapsed : Math.min(scratch.length, Math.round(rate*.16))
    const chunk = scratch.subarray(scratch.length-n)
    const first = Math.min(n, samples.length-cursor)
    samples.set(chunk.subarray(0,first),cursor)
    if (first < n) samples.set(chunk.subarray(first))
    cursor = (cursor+n) % samples.length
    length = Math.min(length+n, samples.length)

    if (pending || now-lastRequest < MIN_INTERVAL_MS || voiced < 7) return
    const phraseBreak = now-lastVoice >= 280 && now-firstVoice >= 1100
    if (!phraseBreak && now-firstVoice < 2100) return
    lastRequest = now
    void transcribe(wav(samples,cursor,length,rate))
    // A little overlap protects words that straddle two recognition windows.
    length = Math.min(length, Math.floor(rate*.45))
    voiced = 0
  }

  return {tick, stop}
}
