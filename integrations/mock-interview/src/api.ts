import { accessHeaders, hosted, serviceUrl } from './hosting.ts'

export type Cue = {
  t: number
  end: number
  phone: string
  stress: number
  shape: 'rest' | 'closed' | 'open' | 'wide' | 'round' | 'teeth'
  power: number
}
export type Engine = 'local' | 'cartesia' | 'browser'
export type Speech = { cues: Cue[]; engine: Engine } & ({ wav: string } | { mp3: string })
export type Transcript = { text: string; engine?: Engine }
export function transcribePath(cartesia: boolean, partial = false) {
  if (!cartesia) return 'transcribe'
  return 'transcribe?cartesia=1' + (hosted && partial ? '&partial=1' : '')
}
export type Options = { available: boolean; provider: string }

function send(path:string, body?:object, signal?:AbortSignal) {
  const raw = body instanceof Blob
  return fetch(serviceUrl(path), {
    method: body ? 'POST' : 'GET',
    priority: path.includes('partial=1') ? 'low' : body ? 'high' : 'auto',
    body: raw ? body : JSON.stringify(body),
    headers: raw ? accessHeaders() : { ...accessHeaders(), 'Content-Type': 'application/json' },
    signal: signal ?? AbortSignal.timeout(30000),
  })
}

async function json<T>(res:Response):Promise<T> {
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The interview service is unavailable. Please try again.')
  }
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Could not complete the request.')
  return data as T
}

export async function request<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  return json<T>(await send(path, body, signal))
}

export function canPlayMp3() {
  return typeof Audio !== 'undefined' && !!new Audio().canPlayType('audio/mpeg')
}

export const speechTimeout = 4500
export type QuestionAudio = Promise<Speech | null>
type ReviewResponse<T> = { result:T; audio?:QuestionAudio }

export async function requestReview<T>(body:object, signal:AbortSignal, cartesia:boolean):Promise<ReviewResponse<T>> {
  const stream = hosted && cartesia && typeof ReadableStream !== 'undefined' &&
    typeof ReadableStream.prototype.getReader === 'function' && typeof TextDecoder !== 'undefined' &&
    typeof Response !== 'undefined' && 'body' in Response.prototype
  if (!stream) return {result:await request<T>('evaluate',body,signal)}
  const payload = {...body, cartesia:true, questionAudio:canPlayMp3() ? 'mp3' : 'wav'}
  return readReviewResponse<T>(await send('evaluate',payload,signal),signal)
}

// A decision is usable as soon as line one arrives. Line two belongs exclusively
// to that decision. A failed voice download must never repeat or erase a review.
export async function readReviewResponse<T>(res:Response, signal:AbortSignal):Promise<ReviewResponse<T>> {
  if (!res.ok || !res.headers.get('content-type')?.includes('application/x-ndjson')) {
    return {result:await json<T>(res)}
  }
  if (!res.body) throw new Error('The interview service returned no review.')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let stopped = false
  function stop() {
    if (stopped) return
    stopped = true
    signal.removeEventListener('abort',stop)
    void reader.cancel().catch(() => {})
  }
  async function line(limit:number) {
    let offset = 0
    while (!stopped && !signal.aborted) {
      const end = buffer.indexOf('\n',offset)
      if ((end < 0 ? buffer.length : end) > limit) throw new Error('Interview response is too large.')
      if (end >= 0) {
        const row = buffer.slice(0,end)
        buffer = buffer.slice(end+1)
        return row
      }
      offset = buffer.length
      const chunk = await reader.read()
      if (chunk.done) {
        if (stopped || signal.aborted) break
        const row = buffer + decoder.decode()
        buffer = ''
        return row
      }
      buffer += decoder.decode(chunk.value,{stream:true})
    }
    throw new Error('Interview response interrupted.')
  }
  signal.addEventListener('abort',stop,{once:true})
  try {
    const result = JSON.parse(await line(65_536)) as T
    const timer = setTimeout(stop,speechTimeout)
    const audio = line(4_500_000).then(raw => {
      const value = JSON.parse(raw)
      const bytes = value?.mp3 ?? value?.wav
      if (value?.engine !== 'cartesia' || typeof bytes !== 'string' || !bytes ||
        !Array.isArray(value.cues) || !value.cues.every((cue:Cue) => cue && Number.isFinite(cue.t) &&
          Number.isFinite(cue.end) && typeof cue.phone === 'string' && Number.isFinite(cue.power))) return null
      return value as Speech
    }).catch(() => null).finally(() => {
      clearTimeout(timer)
      stop()
    })
    return {result,audio}
  } catch (error) {
    stop()
    throw error
  }
}

export function explain(error: unknown) {
  return error instanceof Error && error.name === 'Error'
    ? error.message
    : 'Could not reach the interview service. Please try again.'
}
