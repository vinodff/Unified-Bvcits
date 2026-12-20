import type { Cue } from './api'

export type MouthFrame = {
  phone: string
  frame: number
  opening: number
  width: number
  points: number[]
}
export type MouthLibrary = { frames: MouthFrame[]; triangles: number[][] }
export type Key = { t: number; index: number; jaw: number; opacity: number }

// Piper supplies IPA. The source aligner labels the footage with ARPABET.
// The two numbers describe the typical aperture and width in the normalized crop.
type Target = [phone: string, opening: number, width: number]
const targets: Record<string, Target> = {
  p:['P',0,86], b:['B',0,88], m:['M',0,86], f:['F',4,89], v:['V',5,89],
  θ:['TH',10,92], ð:['DH',8,90], s:['S',6,94], z:['Z',6,92],
  ʃ:['SH',10,81], ʒ:['ZH',10,82], tʃ:['CH',10,83], dʒ:['JH',11,84],
  t:['T',8,89], d:['D',10,90], ɾ:['D',9,90], n:['N',9,88],
  k:['K',14,90], ɡ:['G',13,90], g:['G',13,90], ŋ:['NG',12,89],
  l:['L',13,89], j:['Y',10,94], h:['HH',14,88],
  w:['W',9,76], r:['R',12,80], ɹ:['R',12,80],
  i:['IY',11,99], ɪ:['IH',13,94], ᵻ:['IH',11,92], e:['EY',16,95], ɛ:['EH',19,95],
  æ:['AE',26,97], a:['AA',28,93], ɑ:['AA',28,92], ɒ:['AO',21,83],
  ə:['AH',13,87], ɐ:['AH',16,89], ʌ:['AH',20,90],
  ɝ:['ER',15,83], ɜ:['ER',16,86], ɚ:['ER',12,82],
  o:['OW',15,79], ɔ:['AO',20,81], ʊ:['UH',12,82], u:['UW',9,76],
  aɪ:['AY',25,92], aʊ:['AW',25,88], eɪ:['EY',17,96], oʊ:['OW',17,79], ɔɪ:['OY',21,81],
}
const glide: Record<string, string> = { aɪ:'ɪ', aʊ:'ʊ', eɪ:'i', oʊ:'u', ɔɪ:'ɪ' }
const relatives: Record<string,string> = { ZH:'SH', JH:'SH', CH:'SH', OY:'AO', AW:'AA', TH:'DH', V:'F', P:'B', B:'M', M:'P' }
const fallback = { open:'ɑ', wide:'i', round:'u', teeth:'s', closed:'m', rest:'' }
const limit = (n: number, min: number, max: number) => Math.max(min, Math.min(max,n))

type Gesture = { t: number; until: number; target: Target }
type Choice = { index: number; cost: number; previous?: Choice }

function movement(a: MouthFrame, b: MouthFrame) {
  // The inner upper lip is row 2 in the 6 × 9 mesh from build_mouth.py.
  // Its centre and corners should stay registered even as the jaw opens.
  const centre = 2*(2*9+4)
  const cornerY = 2*(2*9+1)+1
  const shift = ((a.points[centre]-b.points[centre])/5)**2 + ((a.points[cornerY]-b.points[cornerY])/6)**2
  const shape = ((a.width-b.width)/17)**2 + ((a.opening-b.opening)/25)**2
  // Favour adjoining source frames for their consistent lighting and skin texture.
  return shift + shape + .35*Math.min(1,Math.abs(a.frame-b.frame)/12)
}

/** Choose a path through the available takes once per utterance, outside the render loop. */
function match(gestures: Gesture[], frames: MouthFrame[]): Key[] {
  const takes = new Map<string,number[]>()
  frames.forEach((f,i) => {
    if (!takes.has(f.phone)) takes.set(f.phone,[])
    takes.get(f.phone)!.push(i)
  })
  let previous: Choice[] = []
  for (let i=0; i<gestures.length; i++) {
    const {t,target:[phone,open,width]} = gestures[i]
    const options = takes.get(phone) ?? takes.get(relatives[phone]) ?? takes.get('') ?? [0]
    const speed = i ? limit(.065/Math.max(.01,t-gestures[i-1].until),.35,1.65) : 0
    previous = options.map((index,rank) => {
      const f = frames[index]
      const fit = .08*rank + ((f.opening-open)/(open ? 4.5 : .85))**2 + ((f.width-width)/7)**2
      let best: Choice | undefined
      let cost = Infinity
      for (const from of previous) {
        const total = from.cost + speed*movement(frames[from.index],f)
        if (total < cost) {cost = total; best = from}
      }
      return {index, cost:fit+(best ? cost : 0), previous:best}
    })
  }
  if (!previous.length) return []
  let choice: Choice | undefined = previous.reduce((a,b) => a.cost < b.cost ? a : b)
  const keys: Key[] = []
  for (let i=gestures.length-1; i>=0 && choice; i--) {
    const {t,until,target} = gestures[i]
    const {index} = choice
    const opacity = target[0] === 'REST' ? 0 : 1
    const jaw = Math.max(0, (frames[index].opening-2)*.5) * opacity
    if (until > t) keys.push({t:until,index,jaw,opacity})
    keys.push({t,index,jaw,opacity})
    choice = choice.previous
  }
  return keys.reverse()
}

/** Move toward the next vowel early for connected speech. */
export function choreograph(cues: Cue[], frames: MouthFrame[]): Key[] {
  const gestures: Gesture[] = []
  // Tiny timestamp gaps are part of connected speech. Removing these before
  // looking up neighbouring sounds keeps the face from fading for one frame.
  const sounds = cues.filter((cue,i) => {
    if ((cue.phone ?? fallback[cue.shape]) || !i || i === cues.length-1) return true
    return (cue.end ?? cues[i+1].t)-cue.t >= .085 || !cues[i-1].phone || !cues[i+1].phone
  })
  const names = sounds.map(c => c.phone ?? fallback[c.shape])
  const goals = names.map((name,i) => {
    if (!name) return ['REST',0,85] as Target
    const pair = (names[i-1] ?? '') + name
    if (pair === 'dʒ' || pair === 'tʃ') return targets[pair]
    return targets[name] ?? targets[fallback[sounds[i].shape]] ?? targets.ə
  })

  function key(t: number, target: Target, until = t) {
    gestures.push({t,target,until})
  }

  for (let i=0; i<sounds.length; i++) {
    const cue = sounds[i]
    const start = cue.t
    const end = cue.end ?? sounds[i+1]?.t ?? start+.1
    const duration = Math.max(0,end-start)
    const [phone,open,width] = goals[i]
    if (phone === 'REST') {
      const fade = Math.min(.072,duration*.5)
      key(start+fade,goals[i],duration > 2*fade ? end-fade : start+fade)
      continue
    }
    if (!open) {
      // Start closing before the acoustic release. Hold one 30 fps frame when
      // the neighbouring sounds leave enough room, without delaying the vowel.
      const onset = Math.min(start, Math.max(0,start-.012,(gestures.at(-1)?.until ?? 0)+.001))
      // Consecutive closures stay shut throughout the transition. Give the two
      // textures time to blend instead of making a hard cut at their boundary.
      const next = goals[i+1]
      const remainsClosed = next && next[1] === 0 && next[0] !== 'REST'
      key(onset,goals[i],remainsClosed ? onset : Math.min(end,Math.max(onset+1/30,end-.013)))
      continue
    }
    const before = goals[i-1] ?? goals[i]
    const after = goals[i+1] ?? goals[i]
    const vowel = /^[AEIOU]/.test(phone)
    const influence = phone === 'HH' ? .65 : vowel || /^(F|V|W|SH|ZH|CH|JH)$/.test(phone) ? .05 : .24
    const strength = limit(.69+.32*cue.power+(cue.stress === 1 ? .14 : cue.stress === 2 ? .06 : 0),.72,1.16)
    // A rushed vowel has less time to open the jaw. Preserve its original label
    // and sample time, but select a less exaggerated occurrence in the footage.
    const reach = vowel ? .65+.35*limit(duration/.105,0,1) : 1
    const aperture = open*strength*reach*(1-influence) + (before[1]*.3+after[1]*.7)*influence
    const spread = width*(1-influence) + (before[2]*.3+after[2]*.7)*influence
    const ending = glide[names[i]]
    key(start + duration * (ending ? .21 : .39),[phone,aperture,spread])
    if (ending && duration > .065) {
      key(start + duration*.79,targets[ending])
    } else if (duration > .135) {
      // A sustained sound relaxes into its neighbour rather than freezing mid-word.
      key(end-.035,[phone,aperture*.76+after[1]*.24,spread*.76+after[2]*.24])
    }
  }
  return match(gestures,frames)
}

/** Evaluate from the playback clock on every redraw. Dropped frames cannot accumulate drift. */
export function poseAt(keys: Key[], t: number) {
  let lo = 0, hi = keys.length-1
  while (lo < hi) {
    const mid = (lo+hi+1) >> 1
    if (keys[mid].t <= t) lo = mid
    else hi = mid-1
  }
  const a = keys[lo], b = keys[lo+1] ?? a
  const duration = b.t-a.t
  const u = duration > 0 ? limit((t-a.t)/duration,0,1) : 0
  const mix = u*u*(3-2*u)
  return {
    a:a.index, b:b.index, mix,
    jaw:a.jaw+(b.jaw-a.jaw)*mix,
    opacity:a.opacity+(b.opacity-a.opacity)*mix,
  }
}
