import { request, requestReview } from './api'
import { hosted } from './hosting'
import { introduction, isCodingRole, isSkipped, type AnswerReview, type InterviewContext, type Plan, type Turn } from './interview'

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
  return {...reviewDecision(history,result),audio}
}

export async function clarifyQuestion(context:InterviewContext, history:Turn[], signal:AbortSignal) {
  const result = await request<{question:string}>('evaluate',{
    ...reviewPayload(context,history), clarify:true,
  },signal)
  if (!result.question?.trim()) throw new Error('No clarification received.')
  return result.question
}
