import type { Plan } from './interview.ts'

export type RequestKind = 'clarify' | 'repeat' | 'time' | 'present' | 'audio'

// Silence reminders never delay a submitted answer. The extra pause applies
// only to the next reminder after a student explicitly asks for more time.
export function silenceDelay(reminders:number, requestedTime:boolean) {
  if (requestedTime) return 15_000
  return reminders ? 8_000 : 5_000
}

function asksForTime(request:string) {
  if (/^(?:let me think|hold on|wait|give me a moment|i have (?:some )?more time|more time)$/.test(request)) return true
  const duration = request.replace(/^(?:(?:can|could|may) i (?:have|get|take)|give me|i need|i would like|id like|let me think for|wait for) /,'')
    .replace(/^just /,'').replace(/ (?:to think|to answer|to think about it|to think it over)$/,'')
  if (duration === request) return /^(?:one (?:moment|minute|second)|a (?:minute|moment)|a little more time|some more time)$/.test(duration)
  return /^(?:(?:a|one|some|a little|a bit|a few|a couple of|ten|fifteen|twenty|10|15|20) )?(?:(?:more|extra) )?(?:moment|minute|second|seconds|time)$/.test(duration)
}

// Recognize short conversation-management requests before submitting a scored
// turn. Keep the match narrow so anecdotes like "I didn't understand the bug"
// and substantive answers that start with "yes" still go to the interviewer.
export function conversationRequest(message:string, checkingIn=false):RequestKind | null {
  if (!message || message.length > 320) return null
  // Speech recognition can wrap the whole utterance in quotation marks.
  const text = message.toLowerCase().replace(/['’‘"“”]/g,'').replace(/[.,!?;:–—-]/g,' ')
    .replace(/\s+/g,' ').trim()
    .replace(/^(?:(?:no sir|sir|mam|maam|alex|sorry|im sorry|hey|hello|hi|okay|ok|um|uh|actually|please) )+/,'')
    .replace(/(?: (?:sir|mam|maam|alex|please|thanks|thank you))+$/,'')
  if (checkingIn && /^(?:yes|yeah|yep|sure|ok|okay|hello|hi|lets continue|continue|(?:(?:yes|yeah|yep) )?(?:(?:im |i am )?(?:still here|here|back|ready(?: now)?(?: to continue)?)|i can hear you))$/.test(text)) return 'present'
  if (/^(?:can you hear me|am i audible|is my mic working|can you hear my voice|hello|hi|are you there|is anyone there|you there)$/.test(text)) return 'audio'
  // Thinking aloud is not an answer. Hands-free mode would otherwise submit "Hmm" for review.
  if (/^(?:(?:h+m+|u+m+|u+h+|e+r+m*|a+h+|m{2,})\s?)+$/.test(text) ||
    /^(?:so|well|okay|ok|alright|let me see|lets see|one sec|let me think about (?:it|that))$/.test(text)) return 'time'
  // Handle two-part requests from speech recognition, which often omits punctuation.
  const followOn = text.replace(/^(?:i )?(?:didnt|did not|dont|do not|cant|cannot|couldnt|could not) (?:quite )?(?:understand|get|follow)(?: (?:the question|your question|this question|that|it))? (?:so )?(?=(?:(?:can|would|could|will) you )?(?:please )?(?:repeat|rephrase|explain|clarify|simplify|say)\b)/,'')
  const request = followOn.replace(/^(?:(?:could|can|would|will) you (?:please )?|please )/,'')
  if (asksForTime(request)) return 'time'
  if (/^(?:read|ask|say)$/.test(text)) return null
  if (/^(?:what (?:was|is) (?:the|your) question|whats the question|what was that)(?: again)?$/.test(text)) return 'repeat'
  if (/^(?:(?:repeat|say|ask|read)(?: (?:your question|the question|that question|this question|that|it|the last part|the last question))?(?: (?:again|once more|once|more slowly|slowly))?|(?:i )?(?:didnt|did not|couldnt|could not|cant|cannot) (?:hear|catch) (?:you|that|the question|your question)|come again)$/.test(request)) return 'repeat'
  if (/^(?:i )?(?:didnt|did not|dont|do not|cant|cannot|couldnt|could not) (?:quite )?(?:understand|get|follow)(?: (?:the question|your question|the last question|this question|that question|this|that|it|you|what you (?:mean|meant|asked|said|are asking)))?(?: (?:properly|clearly|fully|exactly|at all))?$/.test(text)
    || /^(?:i am |im )?(?:confused (?:by|about) (?:that|the question)|not sure (?:what you mean|i understand)|not clear (?:on|about) the question)$/.test(text)
    || /^(?:explain|clarify|rephrase|simplify|elaborate)(?: (?:on )?(?:that|this|it|(?:your|the|this|that) question|what you mean))?(?: (?:again|once more|in simp(?:le|ler) (?:words|terms)|a bit more))?$/.test(request)
    || /^(?:break (?:it|that) down|put (?:it|that) in simpler words|say that another way|ask that (?:in )?another way)$/.test(request)
    || /^(?:ask|say|explain|rephrase) (?:the question|that question|this question|that|it)(?: again)? (?:in (?:plain english|simpler words|simple terms)|another way|more clearly)$/.test(request)
    || /^(?:what (?:exactly )?(?:do you mean|are you asking)|(?:can|could) i (?:ask for|get) (?:a )?clarification)$/.test(text)
    || /^(?:explain what you mean|what do you mean) by [\p{L}\d+#]+(?: [\p{L}\d+#]+){0,2}$/u.test(request)
    || /^(?:naaku |naku )?(?:question )?(?:ardham|artham) (?:kaledu|kaaledu|kale)$/.test(text)
    || /^(?:నాకు )?(?:ప్రశ్న )?(?:అర్థం|అర్ధం) కాలేదు$/.test(text)) return 'clarify'
  return null
}

// Only hold obviously cut-off recordings. A short but complete answer can be valid.
export function needsTranscriptReview(text: string) {
  return /\b(?:because|and then|but|which means|so that|such as|i mean)\s*[,.;…–—-]*$/i.test(text.trim())
}

export function restatement(question:string, plan?:Plan) {
  if (plan?.id === 'intro') return 'Of course. What made you interested in this job in the first place?'
  // If AI is off or unreachable, preserve the original task and constraints.
  return 'Of course. Let me repeat that, and you can tell me which part is unclear. '+question
}

export function checkIn(count:number, listening:boolean) {
  if (count === 0) return listening
    ? 'Hey, are you still there?'
    : 'Hey, are you still there? You can unmute or use chat.'
  return 'Can you hear me?'
}
