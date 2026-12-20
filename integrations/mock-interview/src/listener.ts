export type Reaction = 'attentive' | 'blink' | 'nod' | 'interested' | 'warm' | 'thoughtful'

type Input = { now: number; active: boolean; talking: boolean; text: string; turn: number }

/** In a long question, leave quiet intervals for an occasional eye-only take. */
export class SpeechBlinks {
  private due?: number
  private random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  update(now: number, speaking: boolean, steady: boolean) {
    if (!speaking) {
      this.due = undefined
      return false
    }
    // Do not catch up after a suspended tab or interrupt a moving head.
    if (this.due === undefined || now > this.due + 1200) {
      this.due = now + 2350 + this.random()*2200
    }
    if (!steady || now < this.due) return false
    this.due = now + 3900 + this.random()*3200
    return true
  }
}

// A small English vocabulary supplies cues for acknowledging what the student says.
const setback = /\b(?:fail(?:ed|ure|ing)?|struggl(?:e|ed|ing)|difficult(?:y|ies)?|challenge[sd]?|obstacles?|issues?|problems?|outage|setback|conflict|mistake|rejected|missed|lost|stuck|uncertain|unsure|unfortunately|layoffs?|laid off|fired|stressful|overwhelmed|hurt|sick|died|passed away|not sure|no idea|don'?t know)\b/
const negative = /\b(?:no|not|never|without|unable|hardly|barely|cannot|(?:could|ca|wo|did|do|does|is|was|were|has|have|had|would|should|are)n'?t)\b/
const achievement = /\b(?:won|proud|awarded|promoted|achieved|accomplished|exceeded|successfully|succeeded|improved|surpassed|passed|solved|resolved|delivered on time|met (?:our|my|the) goal)\b/
const resolution = /\b(?:(?:we|i) (?:solve|resolve)|solved|resolved) (?:the|our|this|that|a) (?:problems?|issues?)\b/g
const improvement = /\b(?:(?:cut|reduced|(?:we|i) reduce|lowered|decreased|saved) (?:\w+ ){0,3}(?:costs?|errors?|bugs?|latency|time|hours?|waste|downtime|expenses?)|(?:grew|increased|raised|boosted|doubled) (?:\w+ ){0,3}(?:sales|revenue|profit|performance|retention|accuracy|efficiency|engagement|conversion|satisfaction))\b/
const detail = /\d|\b(?:percent|million|thousand|api|database|algorithm|python|sql|java|typescript|javascript|react|architecture|prototype|experiment|research|analytics|model|tradeoff|trade off|strategy|metrics?|customer feedback|budget)\b/

/** Only the newly heard part of a rolling transcript or growing draft can trigger a cue. */
function interpret(previous: string[], current: string[]): Reaction | null {
  // Deleting a draft suffix or receiving a shorter transcription adds no new meaning.
  if (current.length < 2 || (' ' + previous.join(' ') + ' ').includes(' ' + current.join(' ') + ' ')) return null
  let overlap = Math.min(previous.length, current.length)
  while (overlap && previous.slice(-overlap).join(' ') !== current.slice(0, overlap).join(' ')) overlap--
  const fresh = current.slice(overlap).join(' ')

  // Retain context for corrections such as “we didn't” followed by “improve sales”.
  // A new subject starts its own claim. A setback in a previous sentence should
  // not cancel a later result, even when the recognizer repeats the old ending.
  const newClaim = /^(?:(?:but|and|so|then|finally|eventually) )*(?:i|we|our|my|they|he|she|the team)\b/.test(fresh)
  const prefix = newClaim ? '' : previous.slice(-6).join(' ')
  const phrase = (prefix + ' ' + fresh).trim()
  // A resolved problem is an outcome, even when the noun arrives in a later partial.
  const unresolved = phrase.replace(resolution, '')
  if (unresolved !== phrase && !prefix.match(resolution)) {
    return negative.test(phrase) || setback.test(unresolved) ? 'thoughtful' : 'warm'
  }
  if (setback.test(fresh) || negative.test(fresh)) return 'thoughtful'
  if (achievement.test(fresh) || (improvement.test(phrase) && !improvement.test(prefix))) {
    return negative.test(phrase) || setback.test(unresolved) ? 'thoughtful' : 'warm'
  }
  return detail.test(fresh) ? 'interested' : null
}

/** Poll on the presentation clock. Each result requests just one clip. */
export class Listener {
  private random: () => number
  private turn?: number
  private raw = ''
  private words: string[] = []
  private readAt = Infinity
  private readBy = Infinity
  private talkingSince?: number
  private nodAt = Infinity
  private blinkAt = Infinity
  private readyAt = 0
  private pending?: { reaction: Reaction; until: number }
  private last = new Map<Reaction, number>()

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  update({now, active, talking, text, turn}: Input): Reaction | null {
    if (!active) {
      this.turn = undefined
      this.raw = text
      this.words = []
      this.pending = undefined
      return null
    }
    if (turn !== this.turn) {
      // Returning from a device dialog must not replay the unchanged draft.
      if (this.turn !== undefined) this.raw = ''
      this.turn = turn
      this.words = []
      this.pending = undefined
      this.talkingSince = undefined
      this.readAt = this.readBy = this.nodAt = Infinity
      this.blinkAt = now + 3000 + this.random()*2600
      this.readyAt = now + 300
      this.last.clear()
    }

    if (text !== this.raw) {
      this.raw = text
      this.pending = undefined
      // Wait briefly for edits, especially a negation, before interpreting a phrase.
      this.readBy = Math.min(this.readBy, now + 1500)
      this.readAt = Math.min(this.readBy, now + 250)
    }
    if (now >= this.readAt) {
      const words = this.raw.toLowerCase().replaceAll('’', "'").match(/[a-z0-9']+/g)?.slice(-48) ?? []
      if (now - this.readAt < 1200) {
        const reaction = interpret(this.words, words)
        if (reaction) this.pending = { reaction, until: now + 1350 }
      }
      this.words = words
      this.readAt = this.readBy = Infinity
    }

    if (talking && this.talkingSince === undefined) {
      this.talkingSince = now
      this.nodAt = now + 5000 + this.random()*3000
    } else if (!talking && this.talkingSince !== undefined) {
      // Wait through a short pause so an incoming transcript can guide the reaction.
      this.nodAt = now - this.talkingSince >= 950 ? now + 700 + this.random()*350 : Infinity
      this.talkingSince = undefined
    }

    if (now < this.readyAt || this.readAt !== Infinity) return null
    if (this.pending) {
      const { reaction, until } = this.pending
      this.pending = undefined
      if (now <= until && this.canRepeat(reaction, now)) return this.play(reaction, now)
    }
    if (now >= this.nodAt) {
      const timely = now - this.nodAt < 500
      this.nodAt = talking ? now + 7000 + this.random()*5000 : Infinity
      if (timely && this.canRepeat('nod', now)) return this.play('nod', now)
    }
    if (now >= this.blinkAt && this.nodAt - now > 1000) return this.play('blink', now)
    return null
  }

  private canRepeat(reaction: Reaction, now: number) {
    return now - (this.last.get(reaction) ?? -Infinity) >= 6500
  }

  private play(reaction: Reaction, now: number) {
    this.last.set(reaction, now)
    if (reaction === 'blink') {
      this.blinkAt = now + 3500 + this.random()*3500
      this.readyAt = now + 1000
    } else {
      const restUntil = now + 2400 + this.random()*700
      // Late transcripts can follow a pause nod before a short answer auto-submits.
      // Blinks keep their usual spacing and canRepeat still prevents another nod.
      this.readyAt = reaction === 'nod' ? now + 480 : restUntil
      this.blinkAt = Math.max(this.blinkAt, restUntil + 200)
    }
    return reaction
  }
}
