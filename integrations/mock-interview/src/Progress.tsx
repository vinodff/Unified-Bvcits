import { memo, useMemo, useRef, useState } from 'react'
import { AudioLines, Check, ChevronDown, ChevronRight, CircleAlert, CircleCheck, CircleHelp, CircleX, Clock3,
  CodeXml, CornerDownRight, MessageCircle, Minus, Network, SkipForward, Target, type LucideIcon } from 'lucide-react'
import type { InterviewContext, Plan, Turn } from './interview.ts'
import { aiPerformance, reviewStatus, type Performance, type ReviewStatus } from './aiPerformance.ts'
import { practiceEvidence, type AreaReview } from './evidence.ts'
import './progress.css'

const symbols = {communication: MessageCircle, coding: CodeXml, technical: Network}

export const ProgressBadge = memo(function ProgressBadge({turns}: {turns:Turn[]}) {
  const answered = turns.filter(t => reviewStatus(t) !== 'skipped').length
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className="progress-badge">
    <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.5"/>
    <text x="12" y="16.1" textAnchor="middle" fill="currentColor" stroke="none" fontSize="12" fontWeight="600">{answered}</text>
  </svg>
})

function Count({icon:Icon, value, label, id}: {icon:LucideIcon; value:number; label:string; id:string}) {
  return <div className="practice-count">
    <div><Icon aria-hidden="true"/><strong data-testid={id}>{value}</strong></div>
    <div>{label}</div>
  </div>
}

function CoverageRing({area}: {area:AreaReview}) {
  const hits = area.goals.filter(goal => goal.answers.length).length
  const total = area.goals.length
  const assessed = area.assessed.length > 0
  const title = assessed ? hits+' of '+total+' elements found' : 'Not assessed'
  return <svg className="practice-ring" width="72" height="72" viewBox="0 0 72 72" role="img" aria-label={title}>
    <circle cx="36" cy="36" r="30" fill="none" stroke="var(--track)" strokeWidth="5.5" pathLength="100"
      strokeDasharray={assessed ? '22 3' : '2 2'} transform="rotate(-84.6 36 36)"/>
    {hits > 0 && <circle cx="36" cy="36" r="30" fill="none" stroke="var(--signal)" strokeWidth="5.5"
      pathLength="100" strokeDasharray={Array.from({length:hits},() => '22 3').join(' ')+' 0 100'}
      transform="rotate(-84.6 36 36)"/>}
    <text x="36" y="42.5" textAnchor="middle" fill="currentColor" fontWeight="600" stroke="none" fontSize="21">
      {assessed ? hits : '–'}{assessed && <tspan fontSize="14" fill="#c9c9d4">/{total}</tspan>}
    </text>
  </svg>
}

function AreaTile({review, compact}: {review: AreaReview; compact: boolean}) {
  const Icon = symbols[review.area]
  const assessed = review.assessed.length > 0
  const pending = review.goals.find(goal => !goal.answers.length)
  const heading = <>
    <CoverageRing area={review}/>
    <div className="practice-skill">
      <h3><Icon size={17} aria-hidden="true"/>{review.title}</h3>
      {!assessed ? <div>{review.applicable ? 'Not assessed' : 'Outside this role'}</div>
        : compact && pending ? <div className="practice-focus"><Target size={13} aria-hidden="true"/>{pending.label}</div>
          : <div>{review.assessed.length === 1 ? '1 answer' : review.assessed.length+' answers'}</div>}
    </div>
  </>
  const checks = <div className="practice-goals">
    {review.goals.map(({label, answers}) => {
      const state = answers.length ? 'shown' : assessed ? 'practice' : 'unassessed'
      const Mark = answers.length ? Check : assessed ? Target : Minus
      const status = answers.length ? 'Seen in '+answers.map(n => 'Q'+n).join(', ') : assessed ? 'Practice' : 'Not assessed'
      return <div key={label} data-goal={state} title={status} className="practice-goal">
        <Mark size={16} aria-hidden="true"/><div>{label}</div>
        <div className="practice-sr">{status}</div>
        {!!answers.length && <div className="practice-reference" aria-hidden="true">
          {answers.map(n => <span key={n}>Q{n}</span>)}
        </div>}
      </div>
    })}
  </div>
  return <div className="practice-tile" data-area={review.area} data-state={assessed ? 'assessed' : 'unassessed'}>
    {compact ? <details>
      <summary className="practice-area">{heading}<ChevronDown size={16} aria-hidden="true"/></summary>
      {checks}
    </details> : <>
      <div className="practice-area">{heading}</div>
      {checks}
    </>}
  </div>
}

const statusLabels: Record<ReviewStatus, [string, LucideIcon]> = {
  correct:['Correct', CircleCheck], partial:['Partial', CircleAlert], incorrect:['Incorrect', CircleX],
  uncertain:['Uncertain', CircleHelp], not_applicable:['Reviewed', MessageCircle],
  pending:['Reviewing', Clock3], unavailable:['Unreviewed', Minus], skipped:['Skipped', SkipForward],
}

function ResultLabel({status, count}: {status:ReviewStatus; count?:number}) {
  const [label,Icon] = statusLabels[status]
  return <span className="ai-label" data-verdict={status}>
    <Icon size={15} aria-hidden="true"/>{label}{count !== undefined && <strong>{count}</strong>}
  </span>
}

function SkillScore({skill}: {skill:Performance['areas'][number]}) {
  const {area,score,samples,title} = skill
  const Icon = symbols[area]
  const rated = score !== null
  return <div className="practice-tile" data-area={area} data-state={rated ? 'assessed' : 'unassessed'} data-score={score}>
    <div className="practice-area">
      <svg className="practice-ring" width="72" height="72" viewBox="0 0 72 72" role="img"
        aria-label={rated ? title+' '+score+' out of 4' : title+' unscored'}>
        <circle cx="36" cy="36" r="30" fill="none" stroke="var(--track)" strokeWidth="5.5" pathLength="100"
          strokeDasharray={rated ? undefined : '2 2'}/>
        {rated && score > 0 && <circle cx="36" cy="36" r="30" fill="none" stroke="var(--signal)" strokeWidth="5.5"
          pathLength="100" strokeDasharray={score*25+' 100'} transform="rotate(-90 36 36)"/>}
        <text x="36" y="42" textAnchor="middle" fill="currentColor" fontWeight="600" stroke="none"
          fontSize={rated && !Number.isInteger(score) ? 17 : 21}>
          {score ?? '–'}{rated && <tspan fontSize="13" fill="#c9c9d4">/4</tspan>}
        </text>
      </svg>
      <div className="practice-skill">
        <h3><Icon size={17} aria-hidden="true"/>{title}</h3>
        <div>{!rated ? 'Not assessed' : samples === 1 ? '1 answer' : 'Average of '+samples+' answers'}</div>
      </div>
    </div>
  </div>
}

const verdictOrder = ['correct','partial','incorrect','uncertain'] as const
function TechnicalReview({report,select}: {report:Performance; select:(number:number)=>void}) {
  const {verdicts,questions} = report
  const counts = verdictOrder.filter(status => verdicts[status] > 0)
  const review = questions.find(q => q.verdict === 'incorrect')
    ?? questions.find(q => q.verdict === 'partial')
    ?? questions.find(q => q.verdict === 'uncertain')
    ?? questions.find(q => q.verdict === 'correct' || q.verdict === 'not_applicable')
  if (!review) return null
  return <div className="ai-results">
    <div className="ai-results-heading">
      <h3>{counts.length ? 'Technical accuracy' : 'Answer feedback'}</h3>
      <button onClick={() => select(review.number)}>Review Q{review.number}<ChevronRight size={15} aria-hidden="true"/></button>
    </div>
    {!!counts.length && <>
      <div className="ai-chart" aria-hidden="true">
        {counts.map(status => <span key={status} data-verdict={status} style={{flex:verdicts[status]}}/>)}
      </div>
      <div className="ai-legend">
        {counts.map(status => <ResultLabel key={status} status={status} count={verdicts[status]}/>)}
      </div>
    </>}
  </div>
}

function ModelReview({report,turns,focus,select}: {
  report:Performance; turns:Turn[]; focus?:number; select:(number:number)=>void
}) {
  const current = focus ? report.questions[focus-1] : undefined
  const answer = current && turns[current.number-1]
  const review = answer && !answer.reviewState ? answer.review : undefined
  const pending = report.questions.filter(q => q.verdict === 'pending').length
  const unreviewed = report.answered-report.reviewed-pending
  return <div className="ai-progress" data-testid="ai-progress">
    <div className="practice-overline" aria-live="polite">
      <h2>{current ? 'Q'+current.number+' · AI review' : 'AI performance'}</h2>
      {current ? <ResultLabel status={current.verdict}/> :
        <div className="practice-key">{report.reviewed} of {report.answered} reviewed</div>}
    </div>
    {!current && (pending > 0 || unreviewed > 0) && <div className="ai-legend ai-status">
      {pending > 0 && <ResultLabel status="pending" count={pending}/>}
      {unreviewed > 0 && <ResultLabel status="unavailable" count={unreviewed}/>}
    </div>}
    <div className="practice-grid">
      {report.areas.map(skill => <SkillScore key={skill.area} skill={skill}/>)}
    </div>
    {!current && <TechnicalReview report={report} select={select}/>}
    {review && <div className="ai-feedback" aria-live="polite">
      {review.rationale && <div data-testid="ai-rationale">
        <MessageCircle size={17} aria-hidden="true"/><div><h3>Assessment</h3>{review.rationale}</div>
      </div>}
      {review.improvement && <div data-testid="ai-improvement">
        <Target size={17} aria-hidden="true"/><div><h3>Next step</h3>{review.improvement}</div>
      </div>}
    </div>}
    <details className="ai-rubric">
      <summary>How scores work</summary>
      <p>Each ring averages the answers assessed for that skill. A dash means there’s no evidence yet. Communication reflects clarity and relevance, technical knowledge reflects accuracy and reasoning, and coding reflects the proposed solution.</p>
      <ol start={0}><li>Unsuccessful attempt</li><li>Major gaps</li><li>Mixed</li><li>Solid</li><li>Precise and complete</li></ol>
    </details>
    <div className="practice-caption">AI feedback can be wrong · Code isn’t run</div>
  </div>
}

type Props = {
  turns:Turn[]
  context:InterviewContext
  ai?:boolean
  compact?:boolean
  active?:Plan
  finished?:boolean
}

export const Progress = memo(function Progress({turns,context,ai=false,compact=false,active,finished=!compact}: Props) {
  const [selected,setFocus] = useState<number>()
  // A retry can resolve to a request for help and remove the selected turn.
  const focus = selected && selected <= turns.length ? selected : undefined
  if (selected !== focus) setFocus(undefined)
  const path = useRef<HTMLDivElement>(null)
  function showFeedback(number:number) {
    // The shortcut disappears in detail view. Keep keyboard focus on the selected question.
    path.current?.querySelector<HTMLButtonElement>('[data-question="'+number+'"]')?.focus()
    setFocus(number)
  }
  const report = useMemo(() => ai
    ? {ai:true as const, ...aiPerformance(turns,focus)}
    : {ai:false as const, ...practiceEvidence(turns,context,focus)}, [ai,turns,context,focus])
  const {questions,answered,skipped,followUps} = report
  const count = questions.length + (active ? 1 : 0)
  const focused = focus ? questions[focus-1] : undefined
  const heading = focused ? 'Q'+focus+' · '+(focused.skipped ? 'Skipped' : 'Answer') : 'Answer checklist'
  return <section aria-label="Practice progress" className={'practice-progress'+(compact ? ' compact' : '')}>
    <div className="practice-stats" aria-live="polite" aria-atomic="true">
      <Count icon={CircleHelp} label="Questions" value={count} id="question-count"/>
      <Count icon={CircleCheck} label="Answered" value={answered} id="answered-count"/>
      <Count icon={CornerDownRight} label="Follow-ups" value={followUps + (active?.followUp ? 1 : 0)} id="followup-count"/>
      <Count icon={SkipForward} label="Skipped" value={skipped} id="skipped-count"/>
    </div>
    {count > 0 && <div ref={path} className="practice-path" role="group" aria-label="Filter by question">
      <button className="practice-all" onClick={() => setFocus(undefined)} aria-pressed={!focus}>All</button>
      {questions.map(q => {
        const verdict = report.ai ? report.questions[q.number-1].verdict : undefined
        const Icon = verdict ? statusLabels[verdict][1] : q.skipped ? SkipForward : q.followUp ? CornerDownRight : Check
        const description = 'Q'+q.number+(q.followUp ? ' · Follow-up' : '')+' · '+
          (verdict ? statusLabels[verdict][0] : q.skipped ? 'Skipped' : 'Answered')
        return <button key={q.number} aria-label={description} title={description} data-verdict={verdict} data-question={q.number}
          onClick={() => setFocus(focus === q.number ? undefined : q.number)}
          aria-pressed={focus === q.number} data-skipped={q.skipped}>
          <Icon size={13} aria-hidden="true"/>{q.number}
        </button>
      })}
      {active && <div className="practice-current" title={finished ? 'Unanswered' : 'Current question'}>
        {finished ? <Minus size={14}/> : <AudioLines size={14}/>}
        <div className="practice-sr">{finished ? 'Unanswered' : 'Current question'}</div>{count}
      </div>}
    </div>}
    {report.ai ? <ModelReview report={report} turns={turns} focus={focus} select={showFeedback}/> : <>
      <div className="practice-overline">
        <h2 aria-live="polite">{heading}</h2>
        <div className="practice-key"><Check size={15}/>Shown<Target size={14}/>Practice</div>
      </div>
      <div className="practice-grid">
        {report.areas.map(review => <AreaTile key={review.area} compact={compact} review={review}/>)}
      </div>
      <div className="practice-caption">Based on answer wording · Correctness unverified</div>
    </>}
  </section>
})
