export type InterviewContext = { name: string; role: string; resume: string; job: string }
export type Plan = {
  id: string
  area: 'communication' | 'technical' | 'coding'
  topic?: string
  followUp: boolean
  closing?: boolean
}
export type AnswerReview = {
  verdict: 'correct' | 'partial' | 'incorrect' | 'not_applicable' | 'uncertain'
  communication: number | null
  technical: number | null
  coding: number | null
  rationale: string
  improvement: string
}
export type Turn = {
  question: string
  answer: string
  clarification?: string
  plan?: Plan
  review?: AnswerReview
  reviewState?: 'pending' | 'unavailable' | 'skipped'
}
type PlannedTurn = Turn & { plan: Plan }
type Prompt = { text: string; plan: Plan }

// Only speak known topics from documents. Never read arbitrary résumé lines aloud.
const topics = [
  'React', 'Angular', 'Vue', 'Svelte', 'Next.js', 'Node.js', 'JavaScript', 'TypeScript',
  'HTML', 'CSS', 'Tailwind', 'Java', 'Spring Boot', 'Python', 'C++', 'C#', '.NET',
  'Rust', 'Golang', 'PHP', 'Ruby', 'Kotlin', 'Swift', 'Flutter', 'Django', 'FastAPI',
  'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'REST APIs', 'GraphQL', 'Git',
  'AWS', 'Azure', 'Google Cloud', 'Docker', 'Kubernetes', 'Linux', 'Terraform', 'CI/CD',
  'machine learning', 'deep learning', 'generative AI', 'AI', 'TensorFlow', 'PyTorch',
  'Pandas', 'data analysis', 'data visualization', 'Excel', 'Power BI', 'Tableau',
  'system design', 'web development', 'automation', 'cybersecurity', 'software testing',
  'Express', 'Flask', 'Kafka', 'Firebase', 'Android', 'iOS', 'microservices', 'computer vision',
  'natural language processing', 'large language models', 'Spark', 'data engineering', 'data pipelines',
  'accessibility', 'unit testing', 'Playwright', 'Selenium', 'JUnit', 'GitHub Actions',
  'user research', 'Figma', 'prototyping', 'graphic design', 'product design', 'UX design',
  'project management', 'product management', 'Agile', 'Scrum', 'market research', 'SEO',
  'content writing', 'digital marketing', 'marketing', 'sales', 'customer service',
  'customer support', 'Salesforce', 'financial analysis', 'accounting', 'budgeting',
  'recruiting', 'training', 'supply chain', 'logistics', 'AutoCAD', 'SolidWorks',
]
const aliases: Record<string, string> = {
  'react.js': 'React', reactjs: 'React', 'vue.js': 'Vue', nextjs: 'Next.js',
  'react js': 'React', 'next js': 'Next.js', 'java script': 'JavaScript', 'type script': 'TypeScript',
  's q l': 'SQL', 'a w s': 'AWS', 'c sharp': 'C#', 'c plus plus': 'C++',
  nodejs: 'Node.js', 'node js': 'Node.js', postgres: 'PostgreSQL', 'rest api': 'REST APIs',
  'amazon web services': 'AWS', gcp: 'Google Cloud', 'powerbi': 'Power BI',
  'artificial intelligence': 'AI', 'data analytics': 'data analysis',
  'restful api': 'REST APIs', 'restful apis': 'REST APIs', 'rest apis': 'REST APIs',
  'express.js': 'Express', 'expressjs': 'Express', 'mongo db': 'MongoDB', 'my sql': 'MySQL',
  'nlp': 'natural language processing', 'llm': 'large language models', 'llms': 'large language models',
}
const labels = new Map(topics.map(topic => [topic.toLowerCase(), topic]))
for (const [alias, topic] of Object.entries(aliases)) labels.set(alias, topic)
const alternatives = [...labels.keys()]
  .sort((a, b) => b.length - a.length)
  .map(term => term.replace(/[.+]/g, '\\$&'))
  .join('|')
const topicPattern = new RegExp(`(?:^|[^\\p{L}\\p{N}_])(${alternatives})(?![\\p{L}\\p{N}_])`, 'giu')

function withoutContacts(text: string) {
  return text.replace(/(?:^|\s)\S*(?:@|https?:\/\/)\S*/gi, ' ')
}

function findTopics(text: string): string[] {
  const stripped = withoutContacts(text).replace(/\s+/g, ' ')
  const matches = stripped.matchAll(topicPattern)
  return [...new Set(Array.from(matches, match => labels.get(match[1].toLowerCase())!))]
}

// A pass is never scored. Keep in step with _SKIP in server/evaluation.py.
const pass = new RegExp(String.raw`^(?:(?:sorry|honestly|to be honest|actually|um+|uh+|okay|ok|so|sir|ma['’]?am)[,.!]?\s+)*`
  + String.raw`(?:\[?skip(?:ped)?\]?|pass|next|next question|no answer|no idea|i have no idea|`
  + String.raw`i (?:don['’]?t|do not) know(?: the answer| this| that)?|i['’]?m not sure|i am not sure|not sure|`
  + String.raw`i (?:don['’]?t|do not) remember|i (?:can['’]?t|cannot) answer(?: this| that)?|`
  + String.raw`(?:can we |let['’]?s )?move on|(?:can you |could you )?(?:please )?ask (?:me )?`
  + String.raw`(?:an easier|a different|another|a simpler) (?:one|question))`
  + String.raw`(?: (?:this |the )?(?:one|question))?(?:,? (?:please|sorry|sir|ma['’]?am))*[.!?]*$`, 'i')
const team = /\b(?:we|our|us)\b/i
const personal = /\b(?:I|my)\b/i
const action = /\bI (?:built|created|designed|led|delivered|cut|reduced|increased|improved|implemented|fixed|developed|tested|organized|managed|wrote|launched|automated|resolved|analyzed|introduced)\b/i
const result = /\b(?:reduced|saved|cut|grew|increased|decreased|improved|faster|slower|lowered|raised|boosted|doubled|shortened)\b/i
const newToTopic = /\b(?:no (?:prior )?experience|never (?:used|worked)|haven['’]?t (?:worked with|used)|(?:don['’]?t|do not) (?:know|use)|new to|hope to learn|just (?:learning|getting started)|still learning)\b/i
// Speech recognition can return "twenty five percent" or "25%".
const units = '(?:one|two|three|four|five|six|seven|eight|nine)'
const teens = 'ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen'
const tens = '(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)'
const percentagePattern = new RegExp(
  String.raw`\b(?:\d{1,3}(?:\.\d+)?|one hundred|${teens}|${tens}(?:[ -]${units})?|${units})\s*(?:%|percent\b)`,
  'i',
)

export function isSkipped(answer: string) {
  return !answer.trim() || pass.test(answer.trim())
}

function evidence(answer: string) {
  const text = answer.trim()
  const outcome = result.test(text)
  return {
    skipped: isSkipped(text),
    teamOnly: team.test(text) && !personal.test(text),
    ownership: action.test(text),
    outcome,
    percentage: outcome ? text.match(percentagePattern)?.[0] : undefined,
  }
}

export function introduction({ name, role }: InterviewContext): string {
  const first = name.trim().split(/\s+/)[0] ?? ''
  const greeting = /^[\p{L}\p{M}'’-]{1,28}$/u.test(first) ? `Hi ${first}` : 'Hi'
  const title = role.trim().replace(/\s+(role|position)$/i, '') || 'Software Engineer'
  const target = /^[\p{L}\p{M}\d .+#&()/'-]{2,65}$/u.test(title) ? `the ${title} role` : 'this role'
  return `${greeting}, thanks for joining. What drew you to ${target}?`
}

/** A programming task belongs in engineering and data roles, or an explicit job requirement. */
export function isCodingRole(context: InterviewContext): boolean {
  const title = context.role.trim() || 'Software Engineer'
  return /\b(?:software (?:engineer\w*|intern|architect|tester)|developer|programmer|programming|front[ -]?end|back[ -]?end|full[ -]?stack|data (?:analyst|engineer\w*|scien\w+)|machine learning|devops|SDET|site reliability|mobile engineer|web engineer|AI engineer|ML engineer)\b/i.test(title)
    || /\b(?:write|writing|build|develop|maintain)\s+(?:[\w-]+\s+){0,2}(?:code|SQL queries|scripts|programs)\b/i.test(context.job)
}

// Only use recognized project types, never a project title, client or line from a document.
const projects: [RegExp, string][] = [
  [/\b(?:search engine|search feature|search tool)\b/i, 'search feature'],
  [/\b(?:chat\s?bot|virtual assistant)\b/i, 'chatbot'],
  [/\b(?:recommendation|recommender) (?:system|engine|model)\b/i, 'recommendation system'],
  [/\b(?:e-?commerce|online shop|online store|shopping cart)\b/i, 'shopping experience'],
  [/\b(?:payments?|checkout) (?:flow|service|system|integration)\b/i, 'payment flow'],
  [/\b(?:dashboard|dashboards)\b/i, 'dashboard'],
  [/\b(?:data|ETL) pipeline\b/i, 'data pipeline'],
  [/\b(?:prediction|classification|regression) model\b/i, 'model'],
  [/\b(?:mobile|Android|iOS) app\b/i, 'mobile app'],
  [/\b(?:web app|web application|website)\b/i, 'web project'],
  [/\b(?:campaign|campaigns)\b/i, 'campaign'],
  [/\b(?:prototype|prototypes)\b/i, 'design project'],
]

function projectIn(text: string) {
  const stripped = withoutContacts(text)
  return projects.find(([pattern]) => pattern.test(stripped))?.[1]
}

function profile(context: InterviewContext) {
  const requirements = findTopics(context.job)
  const skills = findTopics(context.resume)
  const shared = requirements.find(skill => skills.includes(skill))
  const project = projectIn(context.resume)
  const role = context.role.trim() || 'Software Engineer'
  return { context, role, requirements, skills, shared, project, coding: isCodingRole(context) }
}
type Profile = ReturnType<typeof profile>

function ask(id: string, area: Plan['area'], text: string, topic?: string, followUp = false): Prompt {
  return { text, plan: { id, area, topic, followUp } }
}

function experience(p: Profile, turns: PlannedTurn[]): Prompt {
  // A detail volunteered in an earlier answer can survive a short detour about impact.
  const spoken = turns.flatMap(t => findTopics(t.answer))
  const mentioned = spoken.find(topic => p.requirements.includes(topic)) ?? (p.shared ? undefined : spoken[0])
  const skill = p.shared ?? p.skills[0]
  const need = p.requirements[0]
  if (mentioned && !turns.some(t => findTopics(t.question).includes(mentioned))) {
    const text = turns.some(t => evidence(t.answer).ownership)
      ? `You mentioned ${mentioned}. What part of that project was hardest to get right?`
      : `You mentioned ${mentioned}. Can you walk me through a time you used it to solve a problem?`
    return ask('experience', 'technical', text, mentioned, true)
  }
  if (skill && need && !p.shared) {
    return ask('experience', 'technical', `I saw ${skill} on your résumé. What could you bring from that work to a project involving ${need}?`, skill)
  }
  if (skill) {
    return ask('experience', 'technical', `I saw ${skill} on your résumé. Can you walk me through a project where you used it?`, skill)
  }
  if (p.project) {
    return ask('experience', 'technical', `Your résumé mentions a ${p.project}. What problem was it meant to solve, and what did you build?`, p.project)
  }
  if (need) return ask('experience', 'technical', `This role involves ${need}. What experience do you have with that?`, need)
  const project = projectIn(turns[0].answer)
  if (project) return ask('experience', 'technical', `On that ${project}, what decision did you have to make yourself?`, project, true)
  if (p.context.resume.trim()) return ask('experience', 'technical', 'Which experience on your résumé best illustrates how you solve a difficult problem?')
  return ask('experience', 'communication', 'Could you walk me through a project you’re proud of, from school or work?')
}

const demonstrated = /\b(?:tested|compared|benchmark\w*|tracked|measured|verified|validated|confirmed|before and after)\b/i
const justification = /\b(?:because|since|trade[ -]?off|whereas|compared with|rather than|so that)\b/i
const chose = /\b(?:chose|choose|decided|selected|picked|instead|went with|switched to)\b/i

/** Address an unresolved claim before introducing another topic. Each probe is used at most once. */
function probe(last: PlannedTurn, used: Set<string>, coding: boolean): Prompt | undefined {
  const { answer, plan } = last
  const { skipped, teamOnly, percentage, outcome, ownership } = evidence(answer)
  if (skipped) return
  const [spoken] = findTopics(answer)
  const topic = spoken ?? plan.topic
  const follow = (id: string, area: Plan['area'], text: string) => ask(id, area, text, topic, true)
  if (newToTopic.test(answer) && !used.has('novice')) {
    return follow('novice', 'communication', topic
      ? `What would you try first to get some hands-on experience with ${topic}?`
      : 'What’s a new skill you picked up recently, and how did you practice it?')
  }
  if (percentage && !demonstrated.test(answer) && !used.has('metric')) {
    return follow('metric', 'technical', `How did you measure that ${percentage} change?`)
  }
  if (teamOnly && !used.has('ownership')) {
    const project = projectIn(answer)
    return follow('ownership', 'communication', project
      ? `What part of the ${project} did you handle yourself?`
      : 'What part of that work were you personally responsible for?')
  }
  if (chose.test(answer) && !justification.test(answer) && !used.has('decision')) {
    return follow('decision', 'technical', spoken
      ? `What made ${spoken} a better fit than the alternatives you considered?`
      : 'What other options did you consider before making that decision?')
  }
  if (outcome && !demonstrated.test(answer) && !used.has('verification') && !used.has('metric')) {
    return follow('verification', 'technical', 'How did you check whether that change made a difference?')
  }
  if (!used.has('experience') && !used.has('novice')) return
  if (/\b(?:bug|crash\w*|broke|outage|incident|failure|failed)\b/i.test(answer) &&
    !/\b(?:root cause|because|caused by)\b/i.test(answer) && !used.has('diagnosis')) {
    return follow('diagnosis', 'technical', 'What was the first clue that pointed you to the root cause?')
  }
  if (/\b(?:cache|caching|redis)\b/i.test(answer) && !used.has('cache') && coding) {
    return follow('cache', 'technical', 'How would you prevent someone from getting stale data from that cache?')
  }
  if (plan.id === 'fundamentals' || plan.id === 'role-case') {
    if (/\bDNS\b/i.test(answer)) return follow('dns', 'technical', 'How could you tell if the DNS lookup failed or if the web server itself was down?')
    if (/\b(?:logs?|profil\w*|traces?|monitoring)\b/i.test(answer)) {
      return follow('diagnostic-signal', 'technical', 'Which specific measurement would you look for, and how would it change your next step?')
    }
    if (/\b(?:sample|join|duplicate\w*|filter\w*|source data)\b/i.test(answer)) {
      return follow('data-check', 'technical', 'Once you’ve fixed the data, what check would you put in place to catch the issue next time?')
    }
    if (/\b(?:interviews?|usability|feedback|surveys?)\b/i.test(answer)) {
      return follow('feedback', 'communication', 'If two customers gave you opposite feedback, how would you decide which change to make?')
    }
  }
  if (plan.id === 'experience' || plan.id === 'ownership') {
    const project = projectIn(answer)
    if (project && !used.has('audience')) {
      return follow('audience', 'communication', `Who used the ${project}, and how did their feedback change your work?`)
    }
    if (ownership && !outcome && !demonstrated.test(answer) && !used.has('impact')) {
      return follow('impact', 'communication', 'How did you know whether your work helped the people using it?')
    }
    if (spoken && !used.has('challenge')) {
      return follow('challenge', 'technical', `What was the trickiest part of working with ${spoken} on that?`)
    }
  }
}

function questionWording(text: string) {
  // The interviewer may acknowledge the answer in a separate sentence first.
  return (text.trim().split(/(?<=[.!?])\s+/).at(-1) ?? '').toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()
}

export function wasAsked(text: string, turns: Turn[]) {
  const wording = questionWording(text)
  return turns.some(({question, clarification}) => wording === questionWording(question) ||
    Boolean(clarification && wording === questionWording(clarification)))
}

export function isVagueProbe(text: string) {
  const question = questionWording(text).replace(/^(?:(?:can|could|would) you )?(?:please )?/, '')
  return /^(?:(?:tell me (?:a bit )?more|explain (?:a bit )?more|elaborate)(?: (?:on|about) (?:that|this|it|your answer|your approach))?|explain (?:that|your answer|your approach)|what else can you tell me(?: about (?:that|it))?|what did you mean by that|be more specific)$/.test(question)
}

export function assumesDeniedExperience(question: string, answer: string) {
  const wording = questionWording(question)
  if (!/^(?:how|where|when) did you (?:use|apply|implement|integrate|work with)\b|^what did you use\b/.test(wording)) return false
  const asked = findTopics(question)
  const denied = new Set<string>()
  for (const clause of answer.split(/(?<=[.!?;])\s+|\b(?:but|however|i mean|actually)\b/i)) {
    if (/\b(?:did not|didn['’]?t|never|haven['’]?t|have not)\s+(?:use(?:d)?|work(?:ed)? with|try|tried)\b/i.test(clause)) {
      findTopics(clause).forEach(topic => denied.add(topic))
    } else if (/\b(?:i|we)\s+(?:used|worked with|tried)\b/i.test(clause)) {
      findTopics(clause).forEach(topic => denied.delete(topic))
    }
  }
  return asked.some(topic => denied.has(topic))
}

export function groundedFollowUp(turns: Turn[]): Prompt | undefined {
  const last = turns.at(-1)
  if (!last?.plan || last.plan.closing || isSkipped(last.answer)) return
  // Keep the newest self-correction. An earlier estimate or tool may have been withdrawn.
  const corrected = withoutContacts(last.answer).split(/\b(?:i mean|correction|actually)[,:]?\s+/i).at(-1) ?? ''
  const claims = corrected.split(/(?<=[.!?;])\s+|\b(?:but|however)\s+/i)
    .filter(claim => !/\b(?:not|never|no|cannot|\w+n['’]t|maybe|might|could have|would have)\b/i.test(claim))
  const used = new Set<string>(turns.flatMap(({plan}) => plan ? [plan.id] : []))
  const observed = evidence(claims.join(' '))
  const earlierOwnership = last.plan.topic && turns.slice(0,-1).some(turn =>
    turn.plan?.topic === last.plan?.topic && action.test(turn.answer))
  if (observed.ownership || earlierOwnership) used.add('ownership')
  if (demonstrated.test(last.answer)) {
    used.add('metric')
    used.add('verification')
  }
  if (justification.test(last.answer)) used.add('decision')

  for (const claim of claims.reverse()) {
    const next = probe({...last, plan:last.plan, answer:claim}, used, false)
    if (next && !wasAsked(next.text, turns)) return next
  }
}

const dataRole = /\b(?:data analyst|analytics|business intelligence)\b/i
const frontEnd = /\b(?:front[ -]?end|web developer|UI developer)\b/i
const sql = /^(?:SQL|PostgreSQL|MySQL)$/i
const languages = /^(?:Java|JavaScript|TypeScript|Python|C\+\+|C#|Rust|Golang|Kotlin|Ruby|PHP|Swift)$/i

function technicalQuestion(p: Profile, turns: PlannedTurn[]): Prompt {
  const covered = new Set(turns.map(t => t.plan.topic))
  const spoken = turns.flatMap(t => findTopics(t.answer))
  const required = p.requirements.find(t => !covered.has(t))
  const topic = required ?? spoken.at(-1) ?? p.shared ?? p.skills[0] ?? p.requirements[0]
  const practical = (text: string) => ask('role-case', 'technical', text, topic)
  if (topic && sql.test(topic)) return practical(`In ${topic}, joining two tables doubled your row count. How would you find out why?`)
  if (topic && /^(?:Power BI|Tableau|Excel|Pandas|data analysis|data visualization)$/.test(topic)) {
    return practical(`A report in ${topic} shows a different total from the original records. What would you check first?`)
  }
  if (topic && /^(?:React|Vue|Angular|Svelte|Next.js)$/.test(topic)) {
    return practical(`In a ${topic} app, the search results sometimes show the previous query. How would you investigate that?`)
  }
  if (topic && /^(?:Docker|Kubernetes|AWS|Azure|Google Cloud|CI\/CD)$/.test(topic)) {
    return practical(`After a deployment using ${topic}, response times double. What would you look at first?`)
  }
  if (topic && /^(?:machine learning|deep learning|TensorFlow|PyTorch|computer vision)$/.test(topic)) {
    return practical(`On a ${topic} project, a model works well in validation but poorly in production. How would you investigate?`)
  }
  if (topic && languages.test(topic)) {
    return practical(`A ${topic} program works on a small sample but slows down on real data. How would you find the bottleneck?`)
  }
  if (required) return practical(`This role involves ${required}. How would you check the quality of that work before handing it over?`)
  if (dataRole.test(p.role)) return practical('Two dashboards disagree on monthly revenue. What would you compare first?')
  if (frontEnd.test(p.role)) return practical('A form works with a mouse but not a keyboard. How would you find and fix the problem?')
  if (/machine learning|data scien/i.test(p.role)) return practical('Your model has high accuracy but misses most rare cases. Which metric would you examine next, and why?')
  if (/design|research/i.test(p.role)) return practical('Users keep leaving during sign-up. How would you test which part of the experience is causing that?')
  if (/product manager/i.test(p.role)) return practical('A new feature gets plenty of visits but very few repeat users. What would you investigate first?')
  if (/marketing|sales/i.test(p.role)) return practical('A campaign doubled clicks but brought in fewer customers. How would you decide what to change?')
  if (/business analyst/i.test(p.role)) return practical('Two teams disagree about what counts as an active customer. How would you settle the definition?')
  if (!p.coding) return practical('A customer’s requirements change just before delivery. What would you prioritize and why?')
  if (topic) return practical(`On a team using ${topic}, a feature only fails for some users. How would you narrow down the cause?`)
  return ask('fundamentals', 'technical', 'Let’s start with the basics. What happens between entering a web address and seeing the page load?')
}

function codingQuestion(p: Profile, turns: PlannedTurn[]): Prompt {
  // Keep a disclaimer about one language separate from experience with another.
  const unfamiliar = new Set<string>()
  const spoken: string[] = []
  for (const { answer } of turns) {
    for (const clause of withoutContacts(answer).split(/[.!?;]\s+|,\s+(?=I\b)|\b(?:but|however|whereas)\b/i)) {
      const topics = findTopics(clause)
      if (newToTopic.test(clause)) topics.forEach(topic => unfamiliar.add(topic))
      else spoken.push(...topics)
    }
  }
  const tools = [...spoken, ...p.requirements, ...p.skills].filter(topic => !unfamiliar.has(topic))
  const language = tools.find(t => languages.test(t))
  const database = tools.find(t => sql.test(t))
  if ((dataRole.test(p.role) && !unfamiliar.has('SQL')) || (database && !language && !frontEnd.test(p.role))) {
    return ask('code', 'coding', 'An orders table has one row per order and a customer ID. How would you write a SQL query to find customers with at least three orders?', database ?? 'SQL')
  }
  const lead = language ? `Using ${language}` : 'In any language you like'
  if (frontEnd.test(p.role) || p.project === 'search feature') {
    return ask('code', 'coding', `${lead}, how would you remove duplicate search suggestions while keeping the first occurrence of each in order?`, language ?? 'deduplication')
  }
  return ask('code', 'coding', `${lead}, how would you return the first ID that repeats in a list, or null if every ID is unique?`, language ?? 'duplicate detection')
}

function codeFollowUp(turns: PlannedTurn[], used: Set<string>): Prompt | undefined {
  const latest = turns.at(-1)!
  if (isSkipped(latest.answer) || newToTopic.test(latest.answer)) return
  const responses = turns.filter(t => t.plan.area === 'coding').map(t => t.answer).join(' ')
  const topic = latest.plan.topic
  const database = !!topic && sql.test(topic)
  const follow = (id: string, text: string) => ask(id, 'coding', text, topic, true)
  const approach = database
    ? /\b(?:select|having|group by|count|group\w*|aggregate)\b/i
    : /\b(?:set|map|dict\w*|sort\w*|list|hash\w*|array|loop|for|each|iterat\w*|scan\w*|seen|track|store)\b/i
  if (!approach.test(responses)) {
    if (!used.has('walkthrough')) return follow('walkthrough', database
      ? 'Let’s break it down. How could you count the rows for each customer before filtering?'
      : 'Let’s try a small example. As you read each item, how would you remember which ones you’ve seen?')
    return
  }
  const tests = /\b(?:edge case\w*|empty|null input|boundary|no duplicates|no repeats|test case\w*|exactly three|zero orders)\b/i
  if (!used.has('tests') && !tests.test(responses)) {
    return follow('tests', database
      ? 'What sample orders would you use to check the cutoff of three orders per customer?'
      : 'Which edge case might break your approach, and what output would you expect?')
  }
  const complexity = /\b(?:complexity|linear|quadratic|constant time|big o|O\s*\(|index(?:es|ing)?)\b/i
  if (!used.has('complexity') && !complexity.test(responses)) {
    if (database) return follow('complexity', 'If that table grew to millions of orders, how would you check whether the query was efficient?')
    if (/\b(?:set|map|hash\w*|dict\w*)\b/i.test(responses)) {
      return follow('complexity', 'How much time and extra memory would that lookup structure need as the input grows?')
    }
    return follow('complexity', 'How would the running time and memory use of your solution grow with the input size?')
  }
}

/** A finite set of interview goals replaces the turn counter. Each branch consumes
 * a new goal, and follow-ups only run while the answer leaves something to probe. */
function advance(p: Profile, turns: PlannedTurn[]): Prompt | null {
  const last = turns.at(-1)
  if (!last) return ask('intro', 'communication', introduction(p.context))
  if (last.plan.closing) return null
  const used = new Set(turns.map(t => t.plan.id))
  const passedTwice = turns.length >= 2 && turns.slice(-2).every(t => isSkipped(t.answer))
  if (!passedTwice) {
    if (last.plan.area === 'coding') {
      const follow = codeFollowUp(turns, used)
      if (follow) return follow
    } else {
      const follow = probe(last, used, p.coding)
      if (follow) return follow
      if (!used.has('experience') && !used.has('novice')) return experience(p, turns)
      if (!used.has('role-case') && !used.has('fundamentals')) return technicalQuestion(p, turns)
      if (p.coding) return codingQuestion(p, turns)
    }
  }

  const closing = passedTwice
    ? 'Let’s wrap up. Which skill would you most like to practice next?'
    : 'One last question. What would you want to accomplish in your first three months here?'
  return { text: closing, plan: { id: 'close', area: 'communication', followUp: false, closing: true } }
}

export function planQuestion(context: InterviewContext, turns: Turn[]): Prompt | null {
  const p = profile(context)
  const history: PlannedTurn[] = []
  // Support callers with plain question/answer pairs as well as recorded plans.
  for (const turn of turns) {
    const plan = turn.plan ?? advance(p, history)?.plan
    if (!plan) return null
    history.push({ ...turn, plan })
  }
  return advance(p, history)
}

export function nextQuestion(context: InterviewContext, turns: Turn[]): string {
  return planQuestion(context, turns)?.text ?? ''
}

/** Ground coaching in observable answer content, without inferring a hiring score. */
export function reviewInterview(turns: Turn[]): { highlights: string[]; suggestions: string[] } {
  const answers = turns.map(({ answer }, index) => ({ ...evidence(answer), number: index + 1 }))
  const attempted = answers.filter(answer => !answer.skipped)
  if (!attempted.length) {
    return { highlights: [], suggestions: ['Start with two sentences about your background and what interests you about the role.'] }
  }

  const highlights: string[] = []
  const suggestions: string[] = []
  const metric = attempted.find(answer => answer.percentage)
  const owner = attempted.find(answer => answer.ownership)
  if (metric) highlights.push(`You put a number on the change in answer ${metric.number}.`)
  if (owner) highlights.push(`You described an action you personally took in answer ${owner.number}.`)
  if (!highlights.length && turns.at(-1)?.plan?.closing && attempted.length === turns.length) highlights.push('You answered every question in this interview.')

  const group = attempted.find(answer => answer.teamOnly)
  const missing = answers.find(answer => answer.skipped)
  const example = attempted.find(answer => answer.ownership && !answer.outcome)
  if (group) suggestions.push(`In answer ${group.number}, separate what you did from what the team did.`)
  if (example) suggestions.push(`Finish answer ${example.number} with the result of your work. What changed?`)
  if (missing) suggestions.push(`Revisit question ${missing.number} with an example from a class, project or job.`)
  if (!suggestions.length) suggestions.push('Practice telling one example in under a minute, including a decision, a trade-off and the result.')
  return { highlights, suggestions: suggestions.slice(0, 2) }
}
