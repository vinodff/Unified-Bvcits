import { request, requestReview } from './api'
import { hosted } from './hosting'
import { assumesDeniedExperience, groundedFollowUp, introduction, isCodingRole, isSkipped, isVagueProbe, wasAsked, type AnswerReview, type InterviewContext, type Plan, type Turn } from './interview'

export type Decision = {
  review: AnswerReview | null
  question: string | null
  area: Plan['area']
  topic: string
  followUp: boolean
  closing: boolean
}

type ConversationReply =
  | { action:'clarify'; question:string }
  | { action:'repeat' | 'time'; question:null }

export function openingQuestion(context: InterviewContext) {
  // A short greeting can play immediately without a model round trip.
  return {text: introduction(context), plan: {id:'intro', area:'communication', followUp:false} as Plan}
}

export function reviewPayload(context: InterviewContext, history: Turn[]) {
  // Omit earlier scores, private notes and the named greeting.
  const profile = {...context, name:''}
  return {
    consent:true,
    modelFallbacks:hosted,
    adaptiveDialogue:true,
    // Lets the server plan a coding task and a sensible interview length.
    codingRole:isCodingRole(context),
    // The first-party server uses this name to remove matching occurrences
    // from documents and answers. The model receives no name field.
    context,
    turns:history.map(({question,answer,plan,clarification}) => ({
      question: plan?.id === 'intro' ? introduction(profile) : question, answer, plan, clarification,
    })),
  }
}

export function reviewDecision(history:Turn[], result:Decision) {
  const last = history.at(-1)!
  const skipped = isSkipped(last.answer)
  if (!skipped && !result.review) throw new Error('The model returned no assessment. Please retry.')
  const evaluated:Turn = skipped ? {...last,reviewState:'skipped'}
    : {...last,review:result.review!,reviewState:undefined}
  const updated = [...history.slice(0,-1), evaluated]
  if (last.plan?.closing || result.question === null) return {updated,next:null}
  if (!result.question?.trim()) throw new Error('The model returned no question. Please retry.')
  const repeated = wasAsked(result.question, history)
  const wrongPremise = result.followUp && assumesDeniedExperience(result.question,last.answer)
  const alreadyProbed = history.length > 1 && history.slice(-2).every(turn => turn.plan?.followUp)
  if (!skipped && !result.closing && !alreadyProbed && (repeated || wrongPremise || (result.followUp && isVagueProbe(result.question)))) {
    const grounded = groundedFollowUp(history)
    if (grounded) return {updated,next:grounded}
  }
  if ((repeated || wrongPremise) && !result.closing) {
    const alternatives = [
      {text:'Let’s try another angle. What’s one example that shows how you approach a new problem?', area:'communication'},
      {text:'Let’s switch to a practical example. How would you check a result that surprised you?', area:'technical'},
    ] as const
    const next = alternatives.find(({text}) => !wasAsked(text, history))
    if (next) return {updated,next:{text:next.text,plan:{id:'ai-'+(history.length+1),area:next.area,followUp:false}}}
    throw new Error('The interviewer could not choose a new question. Please retry.')
  }
  const plan:Plan = {
    id:'ai-'+(history.length+1), area:result.area, topic:result.topic,
    followUp:result.followUp, closing:result.closing,
  }
  return {updated,next:{text:result.question,plan}}
}

export async function reviewAnswer(context:InterviewContext, history:Turn[], signal:AbortSignal, cartesia = false) {
  const {result,audio} = await requestReview<Decision | ConversationReply>(reviewPayload(context,history),signal,cartesia)
  if ('action' in result) {
    if (result.action === 'clarify' && result.question?.trim()) return result
    if (result.action === 'repeat' || result.action === 'time') return result
    throw new Error('The interviewer could not respond. Please retry.')
  }
  const decision = reviewDecision(history,result)
  // The provider's audio belongs to its original wording.
  return {...decision,audio:decision.next?.text === result.question ? audio : undefined}
}

export async function clarifyQuestion(context:InterviewContext, history:Turn[], signal:AbortSignal) {
  const result = await request<{question:string}>('evaluate',{
    ...reviewPayload(context,history), clarify:true,
  },signal)
  if (!result.question?.trim()) throw new Error('No clarification received.')
  return result.question
}
