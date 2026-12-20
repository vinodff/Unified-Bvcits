import { isCodingRole, isSkipped, type InterviewContext, type Turn } from './interview.ts'

export type Area = 'communication' | 'coding' | 'technical'
type Goal = {label: string; answers: number[]}
export type AreaReview = {area: Area; title: string; assessed: number[]; applicable: boolean; goals: Goal[]}

const labels: Record<Area, {title: string; goals: string[]}> = {
  communication: {
    title: 'Communication',
    goals: ['Set the context', 'Describe your part', 'Explain your reasoning', 'Share the outcome'],
  },
  coding: {
    title: 'Coding',
    goals: ['Outline the algorithm', 'Handle edge cases', 'Describe a test', 'Estimate time or space'],
  },
  technical: {
    title: 'Technical knowledge',
    goals: ['Explain how it works', 'Justify a choice', 'Compare alternatives', 'Show how to verify it'],
  },
}

const sqlGoals = ['Outline the query', 'Check the cutoff', 'Describe a test', 'Check query efficiency']

// The SQL exercise asks for customers with at least three orders. A HAVING clause
// supplies the query, but the student must supply sample data to demonstrate a cutoff check.
function orderQueryEvidence(text: string, query: boolean, test: boolean) {
  const grouping = /\b(?:count|group|aggregate)\w*\b.{0,48}\b(?:per|by|for each)\s+(?:the )?customer\b/i.test(text)
  const samples = /\b(?:orders?|customers?|rows?)\b/i.test(text)
  const atCutoff = /\b(?:exactly|just|only) (?:three|3)\b/i.test(text)
  const aroundCutoff = /\b(?:2|two|4|four)\b/i.test(text) && /\b(?:3|three)\b/i.test(text)
  const cutoff = samples && (atCutoff || aroundCutoff)
  const expected = /\bexpect(?:ing|ed)?\s+\w+|\bshould (?:return|include|exclude|qualify|match|pass|fail|appear)\b/i.test(text)
  const efficiency = /\bexplain (?:analy[sz]e|select)\b|\b(?:check|inspect|review|measure|compare|analy[sz]e|use|add|benchmark|run)\b.{0,48}\b(?:(?:query|execution) plans?|indexes|indices|index|table scans?|query time|execution time|explain)\b/i.test(text)
  return [query || grouping, cutoff, test || (samples && expected), efficiency]
}

// These checks locate evidence in English answers only. They do not rate correctness,
// accent, fluency, speed, résumé claims, or the interviewer's wording.
function answerSignals(answer: string, area: Area, sqlTask: boolean) {
  const text = answer.replace(/(?:^|\s)(?:https?:\/\/\S+|\S+@\S+)/gi, ' ').replace(/\s+/g,' ').trim()
  // A disclaimer about something the student didn't do shouldn't earn a check.
  const observed = text.replace(/\b(?:(?:did|would|have|do|could|will|has|had) not|(?:did|would|have|do|could|has|had|wo|ca)n['’]?t|never|cannot)\b[^.,;?!]*?(?=\bbut\b|[.,;?!]|$)/gi,' ')

  const context = /\b(?:my|our|the|a|an|this|previous|last|college|class|school)\s+(?:[\w'-]+\s+){0,3}(?:project|team|internship|app|dashboard|assignment|course|company|client|role|goal|problem|challenge|system|task|service|job|startup|site|website)\b|\b(?:during|while|when|as)\s+(?:i|we|my|our|the|a)\s+\w+|\b(?:problem|goal|challenge) was\b/i.test(text)
  const ownership = /\b(?:my (?:role|responsibility|task|contribution) was|i(?:['’]d| would| will| can| personally| also)? (?:was responsible for|built|created|made|designed|led|managed|delivered|developed|implemented|wrote|tested|researched|fixed|deployed|introduced|improved|reduced|automated|launched|used|chose|resolved|debugged|worked on|handled|analy[sz]ed|owned|organized|proposed))\b/i.test(observed)
  const why = /\b(?:because|since|so that|to avoid|to prevent|to reduce|to improve|in order to|which (?:helps|allows|prevents|avoids))\s+\S+\s+\S+/i.test(observed)
  const sequence = /\b(?:first|initially|start(?:ed)? by)\b.{3,240}\b(?:then|next|finally|after that)\b/i.test(text)
  const outcome = /\b(?:improved|increased|reduced|decreased|sped up|lowered|saved|cut|shortened|doubled|grew)\s+(?!to\b)\S+|\b(?:resulted in|as a result|outcome was|result was|ended up|users could|we achieved|we shipped|went from)\s+\S+|\b(?:\d+%|percent)\s+(?:faster|slower|higher|lower|more|less)\b/i.test(observed)

  const query = /\bselect\s+[\w*.,]+\s+from\s+\w+|\b(?:group by|order by|partition by|inner join|left join|having count)\s+\w+|\b(?:count|sum|avg)\s*\([^)]+\)/i.test(observed)
  const code = /\b(?:for|while)\s*\([^)]+\)|\bfor \w+ in \w+\s*[:(]|\.(?:map|filter|reduce|forEach|sort)\s*\(/i.test(observed)
  const operation = /\b(?:iterate|loop|walk|scan|traverse|sort|filter|hash|push|pop|enqueue|reverse|split|merge|deduplicate|increment|aggregate|look up)\s+\w+/i.test(observed)
  const structure = /\b(?:use|using|keep|build|create|maintain|store|check|add)\b.{0,42}\b(?:hash ?map|hash ?set|set(?! of)|dictionary|queue|two pointers|stack|lookup table|binary search|sliding window|hash table|array)\b/i.test(observed)
  const data = /\b(?:arrays?|hash ?(?:maps?|sets?|tables?)|binary search|two pointers|sliding window|elements?|integers?|nodes?|linked list|indices|variables?|strings?|algorithm)\b/i.test(observed)
  const algorithm = query || code || ((area === 'coding' || data) && (operation || structure))
  const edges = /\b(?:edge case|corner case|boundary|empty|null|undefined|invalid|malformed|missing|out of range|overflow|negative|single (?:item|element|entry)|zero (?:elements|items|rows)|all (?:equal|identical)|one (?:element|item)|no (?:matches|rows|results))s?\b|\b(?:if|when)\b.{0,55}\b(?:duplicates?|ties|repeated|zero|length 0)\b|\.length\s*={2,3}\s*0|\bis null\b/i.test(observed)
  const testType = /\b(?:unit|integration|regression|load|automated|manual|smoke|stress|acceptance|end.to.end|A\/B)\s+tests?(?:ing)?\b/i.test(observed)
  const example = area === 'coding' && edges &&
    /\b(?:input|array|list|items?|elements?|duplicates?)\b.{0,70}\b(?:expect(?:ed|ing)?|should return|should output)\s+\S+/i.test(observed)
  const test = example || testType || /\b(?:test(?:ed|ing)?|verify|verified|validate[d]?|assert)\s+(?:it |this |that |the )?(?:by|with|using|if|against|on|whether|for|each|inputs?|outputs?|an? |empty|both|multiple|two|three|all)\b|\b(?:assert(?:Equals?)?|expect)\s*\(/i.test(observed)
  const cost = /\b(?:o\s*\(\s*[\w\s*+^²³]+\)|big o(?:h)?\s+(?:of\s+)?\w+)|\b(?:linear|constant|quadratic|logarithmic|exponential|n log n|o of n|o n|o one)\s*(?:time|space|memory|cost|complexity)\b|\b(?:time|space|memory|runtime|complexity) (?:is |would be |of )?(?:linear|constant|quadratic|logarithmic|exponential)\b/i.test(observed)

  const mechanics = algorithm || /\b(?:it|this|that|which|[a-z]+)\s+(?:will |can |would )?(?:stores?|maps?|sends?|returns?|processes?|converts?|retrieves?|reads?|writes?|calls?|compares?|checks?|loads?|groups?|updates?|validates?|removes?|filters?|indexes?|tracks?|caches?|scans?|splits?|joins?|calculates?|fetches?|routes?|connects?)\s+\w+|\b(?:works by|made up of|consists of|based on)\s+\S+\s+\S+/i.test(observed)
  const choice = why || /\b(?:chose|picked|used|selected|prefer(?:red)?|decided on|opted for)\b.{2,60}\b(?:to|for|as)\s+\S+\s+\S+/i.test(observed)
  const compare = /\b(?:instead of|rather than|compared (?:to|with)|trade[ -]?offs?|versus|vs\.?|unlike|whereas|alternatives? (?:was|were|is|include)|faster than|slower than|more memory|less memory)\s+\S+|\b(?:faster|slower|simpler|easier|cheaper|safer|efficient)\b.{0,60}\bbut\b.{3,}/i.test(observed)
  const verify = test || /\b(?:benchmarked|benchmark|measure[d]?|monitored|monitor|tracked|inspect(?:ed)?|profil(?:e|ed)|audit(?:ed)?|compar(?:e|ed))\s+(?:the )?\w+|\b(?:check(?:ed)?|review(?:ed)?)\s+(?:the )?(?:logs|metrics|output|reports|data|latency|results|performance)\b/i.test(observed)

  // Explicit implementation details can cover more than the question's original focus.
  const coding = sqlTask
    ? (area === 'coding' || query) && orderQueryEvidence(observed, query, test)
    : (area === 'coding' || algorithm || cost) && [algorithm, edges, test, cost]
  const technology = /\b(?:cache|database|query|queries|records?|indexes?|server|client|app|api|requests?|logs?|model|backend|frontend|function|service|component|system|pipeline|program|script|code)\b/i.test(observed)
  const technical = area === 'technical' || algorithm || (mechanics && technology) || (choice && (compare || verify))
  return {
    communication: [context, ownership, why || sequence, outcome],
    coding,
    technical: technical ? [mechanics, choice, compare, verify] : undefined,
  }
}

export function practiceEvidence(turns: Turn[], context: InterviewContext, focus?: number) {
  const questions = turns.map(({plan, answer}, index) => ({
    number: index+1,
    area: plan?.area ?? 'communication',
    skipped: isSkipped(answer),
    followUp: !!plan?.followUp,
  }))
  const skipped = questions.filter(item => item.skipped).length
  const followUps = questions.filter(item => item.followUp).length
  const codingRole = isCodingRole(context)
  const sqlTask = turns.some(({plan}) => plan?.area === 'coding' && /^(SQL|PostgreSQL|MySQL)$/i.test(plan.topic ?? ''))
  const areas: AreaReview[] = (Object.keys(labels) as Area[]).map(area => ({
    area,
    title: labels[area].title,
    assessed: [],
    applicable: area !== 'coding' || codingRole || questions.some(item => item.area === 'coding'),
    goals: (area === 'coding' && sqlTask ? sqlGoals : labels[area].goals).map(label => ({label, answers:[]})),
  }))

  for (const item of questions) {
    if (item.skipped || (focus !== undefined && focus !== item.number)) continue
    const evidence = answerSignals(turns[item.number-1].answer, item.area, sqlTask)
    for (const review of areas) {
      const signals = evidence[review.area]
      if (!signals) continue
      review.applicable = true
      review.assessed.push(item.number)
      signals.forEach((present,index) => {
        if (present) review.goals[index].answers.push(item.number)
      })
    }
  }
  return {questions, answered:questions.length-skipped, skipped, followUps, areas}
}
