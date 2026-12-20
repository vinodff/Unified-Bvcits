import { aiPerformance, type Performance, type ReviewStatus } from './aiPerformance.ts'
import { practiceEvidence, type AreaReview } from './evidence.ts'
import type { InterviewContext, Plan, Turn } from './interview.ts'

export type StudentReport = {
  context: InterviewContext
  turns: Turn[]
  ai: boolean
  elapsed: number
  startedAt: number
  reportId: string
  active?: Plan
  completed: boolean
}

const statuses: Record<ReviewStatus, string> = {
  correct:'Correct', partial:'Partial', incorrect:'Incorrect', uncertain:'Uncertain',
  not_applicable:'Reviewed', skipped:'Skipped', pending:'Review pending', unavailable:'Unreviewed',
}

// Only text nodes receive user or model content. Keep accidental pasted credentials
// and meeting links out of the transcript even when the student includes one.
function text(value:string) {
  return value
    .replace(/(?:https?:\/\/[^\s#]+)?#\/meet\/[a-z-]+\/[\w-]+/gi,'[invitation removed]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/gi,'[removed]')
    .replace(/\b(?:sk[-_]|ghp_)[\w-]{10,}|\bbearer\s+\S+|\b[\w-]*(?:api[_ -]?key|password|auth[_-]?token|access[_ -]?token|secret[_-]?(?:access[_-]?)?key)\s*[:=]\s*["']?[^\s"']+/gi,'[removed]')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g,'')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
}

function shortId(id:string) {
  return id.replace(/[^a-z0-9_-]/gi,'').slice(0,24) || 'practice'
}

function duration(seconds:number) {
  const total = Math.max(0,Math.floor(seconds))
  return [Math.floor(total/60),total%60].map(n => String(n).padStart(2,'0')).join(':')
}

const styles = `
:root{color-scheme:dark;--bg:#1f1f1f;--tile:#29292e;--line:#48484f;--muted:#c5c5cf;--ink:#fafafe;
  --accent:#b6b9ff;--teal:#79d5da;--lilac:#e2b5ff;--ok:#88dfbe;--warn:#ffd08b;--bad:#ff9d9d}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 "Segoe UI",system-ui,sans-serif;
  font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
main{width:min(960px,92%);margin:30px auto 56px}
h1,h2,h3,p,dl,dd{margin:0}h1,h2,h3,b,strong{font-weight:600}
h1{font-size:clamp(24px,4vw,34px);line-height:1.2;margin-bottom:8px}
h2{font-size:19px;margin:28px 0 12px}h3{font-size:16px;line-height:1.35}
.line,.legend,.skill,.identity{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.line{justify-content:space-between}
header{border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:24px}
.brand{color:var(--accent);font-weight:650;font-size:17px}
.muted,dt,footer{color:var(--muted);font-size:13px}
.stats,.skills{display:grid;gap:12px}
.stats{grid-template-columns:repeat(4,1fr);margin-top:22px;text-align:center;padding:16px 0;gap:0}
.stats>div+div{border-left:1px solid var(--line)}dd{font-size:24px;font-weight:600}
.skills{grid-template-columns:repeat(3,1fr)}
.box,article{background:var(--tile);border:1px solid var(--line);border-radius:9px}
.skill{padding:16px;flex-wrap:nowrap}
.gauge{display:grid;flex:none;place-items:center;width:68px;height:68px;position:relative;font-size:17px}
.gauge svg{position:absolute;inset:0;width:100%;height:100%}
.gauge small{font-size:12px;color:var(--muted)}
.communication,.uncertain{color:var(--accent)}.coding{color:var(--teal)}.technical{color:var(--lilac)}
.correct{color:var(--ok)}.incorrect{color:var(--bad)}.partial{color:var(--warn)}
.accuracy,.checklist{margin:12px 0;padding:16px}
.bar{height:11px;display:flex;gap:3px;margin:12px 0;border-radius:4px;overflow:hidden}
.bar span{border-top:11px solid currentColor}
.legend{gap:6px 20px;font-size:14px}
ul{margin:0;padding:0 15px 15px 32px;font-size:13px}li+li{margin-top:5px}
article{margin:14px 0;padding:20px;scroll-margin-top:12px}
article:target{outline:2px solid var(--accent)}
article h3{margin:10px 0 7px}article p{white-space:pre-wrap;unicode-bidi:plaintext}
.feedback{border-top:1px solid var(--line);padding-top:12px;margin-top:13px}
.feedback p+p{margin-top:8px}
.feedback strong{color:var(--accent);margin-right:8px}
.jump{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
a{color:var(--ink);text-decoration:none;border:1px solid var(--line);border-radius:5px;padding:6px 10px;font-size:13px}
a:hover,a:focus-visible{outline:2px solid var(--accent)}
footer{border-top:1px solid var(--line);margin-top:28px;padding-top:16px}
@media(max-width:820px){.skills{grid-template-columns:1fr}.skill{padding:12px}.gauge{width:60px;height:60px;font-size:15px}}
@media(max-width:480px){body{font-size:14px}.stats{grid-template-columns:1fr 1fr;row-gap:14px}
  .stats>div:nth-child(3){border:0}article{padding:14px}main{margin:18px auto}}
@media print{
  :root{color-scheme:light;--bg:white;--tile:white;--ink:#16161c;--muted:#484856;--line:#ceced5;
    --accent:#474693;--teal:#216669;--lilac:#704188;--ok:#155e46;--warn:#804a0b;--bad:#9b2626}
  @page{margin:14mm}main{width:100%;margin:0}body{font-size:10pt}
  .skills{grid-template-columns:repeat(3,1fr);gap:6px}.skill{padding:8px;gap:7px}
  .gauge{width:52px;height:52px;font-size:13px}h3{font-size:11pt}
  article,.box,.feedback{break-inside:avoid}article{padding:12px}
  h2,h3{break-after:avoid}.jump,.print-help{display:none}
}`

function skill(area:string,title:string,score:number|null,caption:string,details='') {
  const percentage = (score ?? 0)*25
  return `<div class="box"><div class="skill">
    <div class="gauge ${area}">
      <svg aria-hidden="true" viewBox="0 0 72 72" fill="none" stroke-width="5">
        <circle cx="36" cy="36" r="31" stroke="var(--line)"/>
        <circle cx="36" cy="36" r="31" pathLength="100" transform="rotate(-90 36 36)"
          stroke="currentColor" stroke-dasharray="${percentage} 100"/>
      </svg>
      <strong>${score === null ? '–' : score+'<small>/4</small>'}</strong>
    </div>
    <div><h3>${title}</h3><p class="muted">${caption}</p></div>
  </div>${details}</div>`
}

function assessments(report:Performance) {
  const skills = report.areas.map(({area,title,score,samples}) =>
    skill(area,title,score,!samples ? 'Not assessed' : samples === 1 ? '1 rated answer' : 'Average of '+samples+' answers'))
  const verdicts = (['correct','partial','incorrect','uncertain'] as const).filter(v => report.verdicts[v])
  const chart = verdicts.map(v => '<span class="'+v+'" style="flex:'+report.verdicts[v]+'"></span>')
  const legend = verdicts.map(v => '<b class="'+v+'">'+statuses[v]+' · '+report.verdicts[v]+'</b>')
  return '<h2>AI performance <span class="muted"> · '+report.reviewed+' of '+report.answered+' answers reviewed</span></h2>'+
    '<div class="skills">'+skills.join('')+'</div>'+
    (chart.length ? '<div class="accuracy box"><h3>Technical accuracy</h3><div class="bar" aria-hidden="true">'+
      chart.join('')+'</div><div class="legend">'+legend.join('')+'</div></div>' : '')+
    '<p class="muted">Scores range from 0 to 4. Only rated answers count toward each average. AI feedback can be wrong. Code was reviewed without execution.</p>'
}

function checklist(areas:AreaReview[]) {
  const skills = areas.map(({area,title,goals,assessed,applicable}) => {
    const score = assessed.length ? goals.filter(goal => goal.answers.length).length : null
    const details = assessed.length ? '<ul>'+goals.map(({label,answers}) =>
      '<li>'+label+' · '+(answers.length ? answers.map(n => 'Q'+n).join(', ') : 'Practice')+'</li>').join('')+'</ul>' : ''
    return skill(area,title,score,assessed.length ? 'Checklist items shown' : applicable ? 'Not assessed' : 'Outside this role',details)
  })
  return '<h2>Answer checklist</h2><div class="skills">'+skills.join('')+
    '</div><p class="muted">The checklist uses wording in your answers. Technical correctness was not evaluated.</p>'
}

function entry(turn:Turn, number:number, status:ReviewStatus|'answered') {
  const review = status !== 'answered' && status !== 'skipped' && !turn.reviewState ? turn.review : undefined
  const label = status === 'answered' ? 'Answered' : statuses[status]
  const rating = review ? (['communication','coding','technical'] as const)
    .filter(area => Number.isInteger(review[area]) && review[area]! >= 0 && review[area]! <= 4)
    .map(area => area[0].toUpperCase()+area.slice(1)+' '+review[area]+'/4').join(' · ') : ''
  return '<article id="q'+number+'"><div class="line"><b class="muted">Q'+number+
    (turn.plan?.followUp ? ' · Follow-up' : '')+'</b><strong class="'+text(status)+'">'+text(label)+'</strong></div>'+
    '<h3 dir="auto">'+text(turn.question)+'</h3><p>'+text(turn.answer || 'No answer submitted')+'</p>'+
    (review ? '<div class="feedback">'+(rating ? '<p class="muted">'+rating+'</p>' : '')+
      '<p><strong>Assessment</strong>'+text(review.rationale)+'</p>'+
      '<p><strong>Next step</strong>'+text(review.improvement)+'</p></div>' : '')+'</article>'
}

/** A self-contained snapshot. No storage, network requests, or lookup by meeting ID. */
export function buildStudentReport({context,turns,ai,elapsed,startedAt,reportId,active,completed}:StudentReport) {
  const report = ai ? aiPerformance(turns) : practiceEvidence(turns,context)
  const aiSummary = 'verdicts' in report ? report : undefined
  const date = new Intl.DateTimeFormat('en', {dateStyle:'medium', timeStyle:'short'}).format(startedAt)
  const counts = [
    ['Questions',turns.length+Number(!!active)],['Answered',report.answered],
    ['Follow-ups',report.followUps+Number(!!active?.followUp)],['Skipped',report.skipped],
  ]
  const entries = report.questions.map(q =>
    entry(turns[q.number-1],q.number,'verdict' in q ? q.verdict : q.skipped ? 'skipped' : 'answered'))
  const links = report.questions.map(q => '<a href="#q'+q.number+'">Q'+q.number+'</a>')
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
    '<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>Interview report · '+shortId(reportId)+'</title><style>'+styles+'</style></head><body><main>'+
    '<header class="line"><strong>Interview report</strong><span class="muted">Private report · '+shortId(reportId)+'</span></header>'+
    '<h1>Interview report</h1><div class="line"><div class="identity"><bdi><strong>'+text(context.name.trim() || 'Candidate')+
    '</strong></bdi> · <bdi>'+text(context.role.trim() || 'Software Engineer')+'</bdi></div>'+
    '<span class="muted">'+date+' · '+duration(elapsed)+' · '+(completed ? 'Completed' : 'Left early')+'</span></div>'+
    '<dl class="stats box">'+counts.map(([title,value]) => '<div><dt>'+title+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+
    ('verdicts' in report ? assessments(report) : checklist(report.areas))+
    (active ? '<p class="muted">Q'+(turns.length+1)+' was unanswered when the interview ended.</p>' : '')+
    (entries.length ? '<h2>'+(aiSummary ? 'Answers and feedback' : 'Answers')+'</h2>'+
      '<nav class="jump" aria-label="Jump to an answer">'+links.join('')+'</nav>'+entries.join('') :
      '<h2>No answers recorded</h2>')+
    '<footer>This file contains your interview answers. Keep it private. <span class="print-help">Use Print → Save as PDF for a printable copy.</span></footer></main></body></html>'
}

export function downloadStudentReport(input:StudentReport) {
  const blob = new Blob([buildStudentReport(input)],{type:'text/html;charset=utf-8'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'interview-report-'+shortId(input.reportId)+'.html'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href),30_000)
}
