import type { Cue } from './api'

const letters: Record<string,string> = {
  ch:'tʃ', sh:'ʃ', th:'θ', ph:'f', ng:'ŋ', wh:'w', oo:'u', ee:'i', ea:'i', ai:'eɪ',
  ay:'eɪ', ou:'aʊ', ow:'aʊ', oi:'ɔɪ', oa:'oʊ', er:'ɚ', ar:'ɑ', or:'ɔ', qu:'w',
  a:'æ', c:'k', e:'ɛ', i:'ɪ', j:'dʒ', o:'oʊ', r:'ɹ', u:'ʌ', x:'s', y:'i',
}

function shape(phone: string): Cue['shape'] {
  if (!phone) return 'rest'
  if (/^[pbm]$/.test(phone)) return 'closed'
  if (/^[wuɹɔoɚ]/.test(phone)) return 'round'
  if (/^[ieɛɪ]/.test(phone)) return 'wide'
  if (/^[aæɑʌə]/.test(phone)) return 'open'
  return 'teeth'
}

/** Browser voices lack phoneme timing. Estimate the mouth track and anchor it to word events. */
export function browserTrack(text: string) {
  const cues: Cue[] = []
  const words = new Map<number,number>()
  let time = 0
  function add(phone: string, duration: number) {
    const end = time + duration
    cues.push({t:time, end, phone, stress:0, shape:shape(phone), power:phone ? .8 : 0})
    time = end
  }
  for (const match of text.matchAll(/[a-z0-9]+(?:['’][a-z]+)*|[,.!?:;]+/gi)) {
    const word = match[0].toLowerCase()
    if (/^[,.!?:;]/.test(word)) {
      add('', /[.!?]/.test(word) ? .28 : .15)
      continue
    }
    words.set(match.index, time)
    const units = word.replace(/(.)\1+/g, (pair, c) => /[a-z]/.test(c) && c !== 'e' && c !== 'o' ? c : pair)
      .match(/ch|sh|th|ph|ng|wh|oo|ee|ea|ai|ay|ou|ow|oi|oa|er|ar|or|qu|[a-z0-9]/g) ?? []
    const duration = .056 + .098 / units.length
    for (const unit of units) {
      if (/\d/.test(unit)) {
        add('ə', .12)
        add('n', .08)
      } else add(letters[unit] ?? unit, duration)
    }
  }
  add('', .12)
  return {cues, words, duration:time}
}

function chooseVoice(voices: SpeechSynthesisVoice[]) {
  const english = voices.filter(v => /^en(?:[-_]|$)/i.test(v.lang))
  const local = english.filter(v => v.localService)
  const pool = local.length ? local : english
  return pool.find(v => /\b(?:david|mark|guy|daniel|alex|aaron|reed|fred|ryan|james|rishi|male)\b/i.test(v.name))
    ?? pool.find(v => v.default) ?? pool[0]
}

// Some device voices deliver their word events in bursts. Correct the animation's
// speed over several frames instead of jumping back to an earlier mouth shape.
export function followWord(previous: number, elapsed: number, target: number) {
  const step = Math.max(0, elapsed)
  const error = target - previous - step
  return previous + step + Math.max(-.55*step, Math.min(.55*step, error))
}

export class BrowserSpeech {
  private offset?: number
  private cancel?: () => void
  private sampled = 0
  private playhead = 0

  get time() {
    if (this.offset === undefined) return -1
    const now = performance.now()
    this.playhead = followWord(this.playhead, (now-this.sampled)/1000, (now-this.offset)/1000)
    this.sampled = now
    return this.playhead
  }

  stop() {
    this.cancel?.()
  }

  play(text: string, playing: (cues: Cue[]) => void): Promise<boolean> {
    const synth = window.speechSynthesis
    if (!synth || !window.SpeechSynthesisUtterance) throw new Error('Browser speech is unavailable.')
    const phrase = new window.SpeechSynthesisUtterance(text)
    const voice = chooseVoice(synth.getVoices())
    if (voice) phrase.voice = voice
    phrase.lang = voice?.lang ?? 'en-US'
    const track = browserTrack(text)

    return new Promise((resolve, reject) => {
      let timer: number
      const finish = (outcome: 'done' | 'error' | 'cancel') => {
        if (!this.cancel) return
        this.cancel = undefined
        this.offset = undefined
        window.clearTimeout(timer)
        phrase.onstart = phrase.onend = phrase.onerror = phrase.onboundary = null
        if (outcome !== 'done') synth.cancel()
        if (outcome === 'error') reject(new Error('Browser speech failed. Check audio playback or use captions.'))
        else resolve(outcome === 'done')
      }
      this.cancel = () => finish('cancel')
      // Some devices silently refuse playback instead of firing onerror.
      timer = window.setTimeout(() => finish('error'), 4500)
      phrase.onstart = () => {
        window.clearTimeout(timer)
        timer = window.setTimeout(() => finish('error'), track.duration*2200 + 5000)
        this.offset = this.sampled = performance.now()
        this.playhead = 0
        playing(track.cues)
      }
      phrase.onboundary = event => {
        if (event.name === 'sentence' || this.offset === undefined) return
        const anchor = track.words.get(event.charIndex)
        if (anchor !== undefined) this.offset = performance.now() - anchor*1000
      }
      phrase.onend = () => finish(this.offset === undefined ? 'error' : 'done')
      phrase.onerror = () => finish('error')
      try {
        synth.speak(phrase)
      } catch {
        finish('error')
      }
    })
  }
}
