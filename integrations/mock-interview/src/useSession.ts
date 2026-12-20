import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { isSkipped, planQuestion, type InterviewContext, type Plan, type Turn } from './interview'
import { clarifyQuestion, openingQuestion, reviewAnswer } from './aiInterview'
import { checkIn, conversationRequest, needsTranscriptReview, restatement, silenceDelay, type RequestKind } from './dialogue'
import { captureAnswer, Speaker, useDevice } from './media'
import { hosted, interviewTopics, resetStudentSession } from './hosting'
import type { Resolution, VideoQuality } from './videoQuality'
import type { videoPlayer } from './videoPlayer'
import { explain, request, transcribePath, type Options, type QuestionAudio, type Transcript } from './api'

export type Phase = 'lobby' | 'preparing' | 'speaking' | 'answering' | 'transcribing' | 'summary'
const initial: InterviewContext = { role: 'Graduate Software Engineer', name: '', resume: '', job: interviewTopics }
const acknowledgements = ['Okay.', 'I see.', 'All right.', 'Got it.']

export function useSession(dialogOpen: boolean, available?:boolean) {
  const [context, setContext] = useState(initial)
  const [turns, setTurns] = useState<Turn[]>([])
  const [phase, setPhase] = useState<Phase>('lobby')
  const [question, setQuestion] = useState('')
  const [aside, setAside] = useState('')
  const [clarifying, setClarifying] = useState(false)
  // Preserve a rephrasing for answers such as "the second one" even if an
  // intervening replay or silence prompt changed the visible captions.
  const clarification = useRef<string | undefined>(undefined)
  const reminders = useRef(0)
  const extraTime = useRef(false)
  const [plan, setPlan] = useState<Plan>()
  const [completed, setCompleted] = useState(false)
  const [draft, setDraft] = useState('')
  const [notes, setNotes] = useState('')
  const [notice, notify] = useState('')
  const [start, setStart] = useState(0)
  const [reportId, setReportId] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [automatic, setAutomatic] = useState(true)
  const [typing, setTyping] = useState(false)
  const [talking, setTalking] = useState(false)
  const [phrase, setPhrase] = useState('')
  const [testing, setTesting] = useState(false)
  const [captions, setCaptions] = useState(false)
  const [quality, setQuality] = useState<VideoQuality>('auto')
  const [resolution, setResolution] = useState<Resolution>()
  const [previewTimeout, setPreviewTimeout] = useState(false)
  const [options, setOptions] = useState<Options>({ available: false, provider: '' })
  const [checkingAI, setCheckingAI] = useState(true)
  const [online, setOnline] = useState(false)
  const [failedReview, setFailedReview] = useState('')
  const reviewController = useRef<AbortController | null>(null)
  const [cartesiaAvailable, setCartesiaAvailable] = useState(available ?? false)
  // A meeting URL never grants consent to send audio to a provider.
  const [cartesia, setCartesia] = useState(false)
  const [speaker] = useState(() => new Speaker())
  const player = useRef<ReturnType<typeof videoPlayer> | null>(null)
  const camera = useDevice('video', notify)
  const microphone = useDevice('audio', notify)
  const [hasSpeech, setHasSpeech] = useState(false)
  const sessionId = useRef(0)
  const recording = useRef<ReturnType<typeof captureAnswer> | null>(null)
  const ongoing = phase !== 'lobby' && phase !== 'summary'
  const preparingVideo = phase === 'lobby' && !resolution && !previewTimeout

  useEffect(() => {
    if (!hosted || !cartesia) return
    const controller = new AbortController()
    void speaker.preparePhrases(controller.signal)
    return () => controller.abort()
  }, [cartesia,speaker])

  useEffect(() => {
    if (!preparingVideo) return
    // Keep voice-only practice available when video cannot load.
    const timeout = window.setTimeout(() => setPreviewTimeout(true), 4500)
    return () => window.clearTimeout(timeout)
  }, [preparingVideo])

  useEffect(() => {
    const controller = new AbortController()
    if (hosted) {
      // Start loading the device voice list in the preview, without speaking.
      try {
        window.speechSynthesis?.getVoices()
      } catch {
        // A privacy setting can prevent voice discovery. Retry on the Join gesture.
      }
    } else {
      request<{available:boolean}>('cartesia', undefined, controller.signal).then(({available}) => {
        setCartesiaAvailable(available)
      }).catch(() => {
        if (!controller.signal.aborted) setCartesiaAvailable(false)
      })
    }
    request<Options>('options', undefined, controller.signal).then(setOptions).catch(() => {
      if (!controller.signal.aborted) setOptions({available:false, provider:''})
    }).finally(() => {
      if (!controller.signal.aborted) setCheckingAI(false)
    })
    return () => {
      controller.abort()
      reviewController.current?.abort()
      sessionId.current++
      speaker.dispose()
    }
  }, [speaker])

  useEffect(() => {
    if (!ongoing) return
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now()-start)/1000)), 1000)
    return () => window.clearInterval(timer)
  }, [start, ongoing])

  function finish() {
    sessionId.current++
    reviewController.current?.abort()
    clarification.current = undefined
    setAside('')
    setClarifying(false)
    setFailedReview('')
    setTurns(previous => previous.map(turn => turn.reviewState === 'pending'
      ? {...turn,reviewState:'unavailable'} : turn))
    speaker.dispose()
    recording.current?.cancel()
    mic.stop()
    camera.stop()
    setPhase('summary')
    setDraft('')
    notify('')
    setCartesia(false)
  }

  function back() {
    setOnline(false)
    setResolution(undefined)
    setPreviewTimeout(false)
    setPhase('lobby')
    setTurns([])
    setQuestion('')
    setPlan(undefined)
    setCompleted(false)
    setNotes('')
    setReportId('')
  }

  function newStudent() {
    back()
    resetStudentSession()
    setContext(initial)
    setElapsed(0)
    setStart(0)
    setPhrase('')
    setDraft('')
    setAutomatic(true)
    setCaptions(false)
  }

  // A short local acknowledgment can span transcription and review. Never
  // send the microphone recording or a partial transcript for grading here.
  function acknowledge(id:number, text:string) {
    if (!hosted || !cartesia || !speaker.hasPhrase(text) || sessionId.current !== id) return false
    const clear = () => { if (sessionId.current === id) setAside('') }
    void speaker.speak(text, () => {
      if (sessionId.current === id) setAside(text)
    }, clear, true).catch(clear)
    return true
  }

  function submit(value: string, acknowledgedId?:number) {
    recording.current?.cancel()
    setDraft('')
    setTyping(false)
    const kind = conversationRequest(value, reminders.current > 0 || extraTime.current)
    if (kind) {
      void respond(kind, value.trim(), acknowledgedId !== undefined)
      return
    }
    const history = [...turns, { question, answer:value.trim(), plan, clarification:clarification.current }]
    setTurns(history)
    void ask(history,{acknowledgedId})
  }

  async function ask(history:Turn[], {replay = false, opening, ai = online, acknowledgedId}: {
    replay?:boolean; opening?:Promise<void>; ai?:boolean; acknowledgedId?:number
  } = {}) {
    const id = acknowledgedId ?? ++sessionId.current
    reminders.current = 0
    extraTime.current = false
    if (acknowledgedId === undefined) {
      setAside('')
      speaker.stop()
    }
    notify('')
    setTesting(false)
    setPhase('preparing')
    const profile = context.role.trim() ? context : {...context, role:initial.role}
    let next: {text:string;plan?:Plan} | null
    let audio:QuestionAudio | undefined
    if (replay) next = {text:clarification.current ?? question,plan}
    else if (!ai) next = planQuestion(profile,history)
    else if (!history.length) next = openingQuestion(profile)
    else {
      setQuestion('')
      setFailedReview('')
      const latest = history.at(-1)!
      const earlier = history.slice(0,-1)
      setTurns([...earlier,{...latest,reviewState:'pending'}])
      const controller = new AbortController()
      reviewController.current?.abort()
      reviewController.current = controller
      const timeout = window.setTimeout(() => controller.abort(), 24000)
      try {
        const pending = reviewAnswer(profile,history,controller.signal,cartesia)
        if (acknowledgedId === undefined && !latest.reviewState && !isSkipped(latest.answer)) {
          acknowledge(id,acknowledgements[earlier.length % acknowledgements.length])
        }
        const decision = await pending
        if (sessionId.current !== id) return
        if ('action' in decision) {
          setTurns(earlier)
          setQuestion(latest.question)
          void respond(decision.action, {original:latest.question, rephrasing:decision.question})
          return
        }
        setTurns(decision.updated)
        next = decision.next
        audio = decision.audio
      } catch (error) {
        if (sessionId.current !== id) return
        setTurns([...earlier,{...latest,reviewState:'unavailable'}])
        setFailedReview(controller.signal.aborted ? 'The AI review timed out.' : explain(error))
        return
      } finally {
        window.clearTimeout(timeout)
        if (sessionId.current === id) setAside('')
        // Leaving after the assessment arrives must still cancel the voice stream.
        const release = () => {
          if (reviewController.current === controller) reviewController.current = null
        }
        if (audio) void audio.then(release,release)
        else release()
      }
    }
    if (!next) {
      setCompleted(true)
      setQuestion('')
      setPlan(undefined)
      finish()
      return
    }
    const text = next.text
    setPlan(next.plan)
    if (sessionId.current !== id) return
    if (!replay) clarification.current = undefined
    if (!replay) setQuestion(text)
    else if (clarification.current) setAside(text)
    await say(text,id,opening,false,audio)
  }

  async function say(text:string, id:number, opening?:Promise<void>, transient=false, audio?:QuestionAudio) {
    function resume() {
      if (sessionId.current !== id) return
      if (transient) setAside('')
      setPhase('answering')
    }
    try {
      const engine = await speaker.speak(text,
        () => { if (sessionId.current === id) setPhase('speaking') },
        resume, cartesia, opening, audio)
      if (id === sessionId.current && cartesia && engine && engine !== 'cartesia') {
        notify('Cartesia voice unavailable. Using the device voice for this question.')
      }
    } catch {
      if (sessionId.current !== id) return
      notify('Voice playback failed. Open More to replay or turn on captions.')
      resume()
    }
  }

  // An aside is spoken with the same voice and video as a question, but cannot
  // advance the plan or become evidence in the student's performance report.
  async function respond(kind:RequestKind | 'check', input:string | {original:string; rephrasing:string|null} = '',
    acknowledged = false) {
    const id = ++sessionId.current
    // A model response may arrive during the acknowledgment. Let speak()
    // finish that short clip while loading the next spoken line.
    if (typeof input === 'string' && !acknowledged) speaker.stop()
    setPhase('preparing')
    setAside('')
    notify('')
    const count = reminders.current
    reminders.current = kind === 'check' ? count + 1 : 0
    extraTime.current = kind === 'time'
    const original = typeof input === 'string' ? question : input.original
    const activeQuestion = clarification.current ?? original
    let text = activeQuestion
    if (kind === 'check') text = checkIn(count,listening)
    if (kind === 'time') text = 'Sure, take a moment.'
    if (kind === 'present') text = 'Great, thanks. Let’s pick up where we left off. '+activeQuestion
    if (kind === 'audio') text = 'I got your message. Let’s go back to the question. '+activeQuestion
    if (kind === 'clarify') {
      // The model can recognize an indirect request and rephrase it in the
      // same response. Only an explicit local request needs a separate call.
      let rephrasing = typeof input === 'string' ? null : input.rephrasing
      if (online && typeof input === 'string') {
        setClarifying(true)
        const controller = new AbortController()
        reviewController.current = controller
        const timeout = window.setTimeout(() => controller.abort(), 12000)
        try {
          const latest = {question:original, plan, answer:input, clarification:clarification.current}
          rephrasing = await clarifyQuestion(context,[...turns,latest],controller.signal)
        } catch {
          // Keep the original question open even when the model is unavailable.
          if (sessionId.current === id) notify('AI rephrasing is unavailable. You can still answer this question.')
        } finally {
          window.clearTimeout(timeout)
          if (reviewController.current === controller) reviewController.current = null
          if (sessionId.current === id) setClarifying(false)
        }
      }
      if (sessionId.current !== id) return
      if (rephrasing) clarification.current = rephrasing
      text = rephrasing ?? restatement(activeQuestion,plan)
    }
    setAside(text === original ? '' : text)
    await say(text,id,undefined,kind !== 'clarify' && text !== clarification.current)
  }

  function join(ai = online) {
    if (phase !== 'lobby' || preparingVideo) return
    setOnline(ai)
    // An optional provider can take longer than a browser's user-gesture window.
    if (window.AudioContext && (!hosted || cartesia)) speaker.unlock()
    setStart(Date.now())
    // This public label belongs to one report. It is unrelated to invitation
    // credentials and to the browser's private rate-limit session.
    setReportId(crypto.randomUUID().replaceAll('-','').slice(0,16))
    setElapsed(0)
    setCaptions(false)
    setTyping(false)
    setDraft('')
    setTurns([])
    void ask([],{opening:player.current?.enterMeeting(),ai})
  }

  function interrupt() {
    if (phase !== 'speaking') return
    speaker.stop()
    setAside('')
    setPhase('answering')
  }

  async function testAudio() {
    const id = ++sessionId.current
    notify('')
    if (testing) {
      speaker.stop()
      setTesting(false)
      return
    }
    setTesting(true)
    try {
      const engine = await speaker.speak('Hi there. Can you hear me clearly?', () => {}, () => setTesting(false), cartesia)
      if (id === sessionId.current && cartesia && engine && engine !== 'cartesia') {
        notify('Cartesia voice unavailable. Playing the device voice.')
      }
    } catch (error) {
      if (id !== sessionId.current) return
      setTesting(false)
      notify(explain(error))
    }
  }

  const transcribe = useEffectEvent(async (blob: Blob, review: boolean) => {
    const id = ++sessionId.current
    setPhase('transcribing')
    notify('')
    let acknowledgedId:number | undefined
    // Fast transcripts can use the actual intent immediately. On a slower
    // upload, acknowledge the pause neutrally, without assuming an answer.
    const timer = hosted && cartesia && online && automatic && !review && !draft.trim()
      ? window.setTimeout(() => {
          if (acknowledge(id,turns.length % 2 ? 'All right.' : 'Okay.')) acknowledgedId = id
        }, 350) : undefined
    try {
      const result = await request<Transcript>(transcribePath(cartesia), blob)
      if (sessionId.current !== id) return
      const answer = result.text.trim()
      const unfinished = needsTranscriptReview(answer)
      if (!answer) {
        if (acknowledgedId !== undefined) speaker.stop()
        setAside('')
        notify('I couldn’t hear that. Try again or type your answer in Chat.')
        setPhase('answering')
      } else if (review || !automatic || unfinished || draft.trim()) {
        if (acknowledgedId !== undefined) speaker.stop()
        setAside('')
        setDraft(old => [old.trim(), answer].filter(Boolean).join(' '))
        setTyping(true)
        setPhase('answering')
        if (unfinished) notify('Your answer may have been cut off. Finish it in Chat or choose Speak instead.')
      } else submit(answer,acknowledgedId)
      if (answer && !unfinished && cartesia && result.engine === 'local' && (sessionId.current === id || !plan?.closing)) {
        notify('Cartesia unavailable. This answer was transcribed locally.')
      }
    } catch (error) {
      if (sessionId.current !== id) return
      if (acknowledgedId !== undefined) speaker.stop()
      setAside('')
      setTyping(true)
      setPhase('answering')
      notify(explain(error))
    } finally {
      window.clearTimeout(timer)
    }
  })

  const listening = phase === 'answering' && !!microphone.stream && !typing && !dialogOpen && (!hosted || cartesia)
  const checkSilence = useEffectEvent(() => {
    if (phase !== 'answering' || !question || dialogOpen || document.hidden || typing || draft ||
        talking || hasSpeech || recording.current?.hasAnswer() || reminders.current >= 2) return
    void respond('check')
  })
  useEffect(() => {
    if (phase !== 'answering' || !question || dialogOpen || typing || draft || talking || hasSpeech ||
        reminders.current >= 2) return
    let timer:number | undefined
    const schedule = () => {
      window.clearTimeout(timer)
      if (document.hidden) return
      timer = window.setTimeout(checkSilence, silenceDelay(reminders.current,extraTime.current))
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [phase,question,dialogOpen,typing,draft,talking,hasSpeech])
  const preserve = useRef(false)
  function reviewPartial() {
    if (!recording.current?.hasVoice()) return
    preserve.current = true
    recording.current.submit()
    setPhase('transcribing')
    setTyping(true)
  }
  const mic = {
    ...microphone,
    toggle: () => {reviewPartial(); microphone.toggle()},
    select: (id: string) => {reviewPartial(); microphone.select(id)},
  }
  useEffect(() => {
    const stream = microphone.stream
    if (!listening || !stream) return
    preserve.current = false
    const id = sessionId.current
    const fail = () => {
      if (id !== sessionId.current) return
      notify('No clear audio was recorded. Open Chat to type or try speaking again.')
      setTyping(true)
      setPhase('answering')
    }
    try {
      const active = captureAnswer(speaker.unlock(), stream, automatic, blob => {
        if (id === sessionId.current) void transcribe(blob, preserve.current)
      }, voice => {
        setTalking(voice)
        if (voice && recording.current?.hasAnswer()) setHasSpeech(true)
      }, fail, text => {
        if (sessionId.current === id) setPhrase(text)
      }, cartesia)
      recording.current = active
      return () => {
        if (!preserve.current) active.cancel()
        recording.current = null
        setTalking(false)
        setHasSpeech(false)
        setPhrase('')
      }
    } catch {
      fail()
    }
    // The recorder owns exactly this turn, ending when the input or answer mode changes.
  }, [microphone.stream, listening, automatic, speaker, cartesia])

  // Keep an ambiguous utterance out of the live progress and transcript until
  // the AI decides whether it answers the question or asks for help.
  const reviewing = online && phase === 'preparing' && turns.at(-1)?.reviewState === 'pending' && !failedReview
  const acknowledging = (reviewing || phase === 'transcribing') && acknowledgements.includes(aside)
  const visibleTurns = reviewing ? turns.slice(0,-1) : turns
  return {
    attention: {
      active: (phase === 'answering' || (online && phase === 'preparing' && !!turns.length)) && !dialogOpen,
      text: listening ? phrase : draft, talking, turn: visibleTurns.length,
    },
    camera, mic, speaker, context, setContext, notice, notify, phase, ongoing,
    question: clarification.current ?? question, completed,
    currentPlan: (question || reviewing) && !completed ? plan : undefined,
    aside, clarifying, clarify: () => void respond('clarify','Could you explain the question in simpler words?'),
    reviewing, acknowledging,
    failedReview, retryReview: () => { if (failedReview) void ask(turns) },
    turns:visibleTurns, elapsed, start, reportId, finish, back, newStudent, submit, join, interrupt, replay: () => ask(turns, {replay:true}),
    notes, setNotes,
    quality, setQuality, resolution, setResolution, preparingVideo, player,
    testAudio, testing, listening, talking, typing, hasSpeech, draft, setDraft,
    setTyping: (next: boolean) => {
      if (next) reviewPartial()
      setTyping(next)
    },
    captions, setCaptions, online, setOnline, options, checkingAI, automatic, setAutomatic,
    cartesiaAvailable, cartesia, setCartesia: (enabled:boolean) => {
      if (hosted && !enabled) microphone.stop()
      setCartesia(enabled)
    },
    reviewPartial, doneTalking: () => recording.current?.submit(),
  }
}
export type Session = ReturnType<typeof useSession>
