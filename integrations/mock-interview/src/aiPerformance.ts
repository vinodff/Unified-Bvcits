import { isSkipped, type AnswerReview, type Turn } from './interview.ts'

export type ReviewStatus = AnswerReview['verdict'] | 'pending' | 'unavailable' | 'skipped'
const skills = [
  {area:'communication', title:'Communication'},
  {area:'coding', title:'Coding'},
  {area:'technical', title:'Technical knowledge'},
] as const

export function reviewStatus(turn: Turn): ReviewStatus {
  // A pass still counts as skipped while the model plans the next question.
  if (!turn.review && isSkipped(turn.answer)) return 'skipped'
  return turn.reviewState ?? turn.review?.verdict ?? 'unavailable'
}

/** The question filter narrows skill averages. Counts always describe the entire session. */
export function aiPerformance(turns: Turn[], focus?: number) {
  const verdicts = {correct:0, partial:0, incorrect:0, uncertain:0}
  const selected: AnswerReview[] = []
  let reviewed = 0
  let skipped = 0
  let followUps = 0
  const questions = turns.map((turn,index) => {
    const number = index+1
    const verdict = reviewStatus(turn)
    const followUp = !!turn.plan?.followUp
    if (followUp) followUps++
    if (verdict === 'skipped') skipped++
    if (turn.review && !turn.reviewState) {
      reviewed++
      if (turn.review.verdict !== 'not_applicable') verdicts[turn.review.verdict]++
      if (focus === undefined || number === focus) selected.push(turn.review)
    }
    return {number, verdict, followUp, skipped:verdict === 'skipped'}
  })

  const areas = skills.map(({area,title}) => {
    let samples = 0
    let points = 0
    for (const review of selected) {
      const value = review[area]
      if (value !== null && Number.isInteger(value) && value >= 0 && value <= 4) {
        samples++
        points += value
      }
    }
    const score = samples ? Math.round(points*10/samples)/10 : null
    return {area, title, score, samples}
  })
  return {questions, answered:questions.length-skipped, skipped, followUps, reviewed, verdicts, areas}
}
export type Performance = ReturnType<typeof aiPerformance>
