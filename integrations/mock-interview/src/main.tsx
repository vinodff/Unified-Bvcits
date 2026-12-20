import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ChevronDown, CircleHelp, Download, LoaderCircle, Maximize, Mic, MicOff,
  Minimize, Settings, Square, Video, VideoOff, Volume2, X } from 'lucide-react'
import '@fontsource-variable/manrope'
import { useSession, type Session } from './useSession'
import { hosted, mediaUrl, meetingTitle, openRoom } from './hosting'
import { reviewInterview } from './interview'
import { Progress } from './Progress'
import { downloadStudentReport } from './studentReport'
import { Setup, Popover, type Open, type Modal } from './Setup'
import { RoomLink, useRoom } from './Meeting'
import { Call } from './Call'
import { DownloadNotes } from './CallExtras'
import './style.css'
import './meeting.css'
import './lobby.css'

function timer(total: number) {
  return [Math.floor(total/60), total%60].map(n => String(n).padStart(2,'0')).join(':')
}

function Clock() {
  const [date, setDate] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setDate(new Date()), 10000)
    return () => window.clearInterval(id)
  }, [])
  return <time className="clock" dateTime={date.toISOString()}>
    {date.toLocaleTimeString('en-US', {hour:'numeric',minute:'2-digit'})}
    <span/> {date.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}
  </time>
}

function IconButton({label, children, action, pressed, className = '', disabled}: {
  label:string; children:ReactNode; action:()=>void; pressed?:boolean; className?:string; disabled?:boolean
}) {
  return <button className={'icon '+className} onClick={action} title={label} aria-label={label}
    aria-pressed={pressed} disabled={disabled}>{children}</button>
}

function Header({s,open,room}: {s:Session; open:Open; room:ReturnType<typeof useRoom>}) {
  return <header>
    <h1 className="meeting-title">{meetingTitle}</h1>
    {s.phase !== 'summary' && <RoomLink room={room} onFallback={() => open('link')}/>}
    <div className="header-tools">
      <Clock/>
      <IconButton action={() => open('help')} label="Help"><CircleHelp/></IconButton>
      <IconButton action={() => open('settings')} label="Settings"><Settings/></IconButton>
    </div>
  </header>
}

function SelfView({s}: {s: Session}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current!
    video.srcObject = s.camera.stream ?? null
    return () => {video.srcObject = null}
  }, [s.camera.stream])
  return <div className={'self-view' + (s.talking ? ' talking' : '')}>
    <video hidden={!s.camera.stream} autoPlay muted playsInline ref={ref} aria-label="Camera preview" />
    {!s.camera.stream && <div className="avatar">{s.context.name.trim().charAt(0).toUpperCase() || 'Y'}</div>}
    <span className="self-name">You</span>
    {!s.mic.stream && <div className="muted"><MicOff size={13}/></div>}
  </div>
}

function PreviewLabels({expanded,toggle}: {expanded:boolean;toggle:()=>void}) {
  return <>
      <div className="interviewer-profile">
        <div className="profile-photo" aria-hidden="true">
          AM
          <img alt="" src={mediaUrl('interviewer-1080.jpg')} onError={event => {event.currentTarget.hidden = true}}/>
        </div>
        <strong>Alex Morgan</strong>
        <span>AI interviewer</span>
      </div>
      <IconButton className="expand" action={toggle}
        label={expanded ? 'Exit full screen' : 'Full screen'}>{expanded ? <Minimize/> : <Maximize/>}</IconButton>
  </>
}

function Devices({s,open}: {s:Session;open:Open}) {
  return <div className="devices">
    {(['audio','video'] as const).map(kind => {
      const audio = kind === 'audio'
      const device = audio ? s.mic : s.camera
      const enabled = !!device.stream
      const Glyph = device.pending ? LoaderCircle : audio ? (enabled ? Mic : MicOff) : (enabled ? Video : VideoOff)
      const label = audio ? 'microphone' : 'camera'
      const action = device.pending ? 'Cancel '+label : 'Turn '+ (enabled ? 'off ' : 'on ')+label
      return <div key={kind} className={'device'+ (enabled ? ' on' : '')}>
        <button className="toggle" onClick={hosted && audio && !s.cartesia ? () => open('consent') : device.toggle}
          aria-label={action} title={action} aria-pressed={enabled}>
          <Glyph className={device.pending ? 'spin' : ''} size={20}/>
          <span>{(audio ? 'Mic' : 'Camera') + (enabled ? ' on' : ' off')}</span>
        </button>
        <IconButton className="choose" label={audio ? 'Microphone settings' : 'Camera settings'}
          action={() => open(kind)}><ChevronDown size={15}/></IconButton>
      </div>
    })}
    <button className="test" disabled={s.preparingVideo} onClick={() => void s.testAudio()}>
      {s.testing ? <Square size={16}/> : <Volume2 size={19}/>}{s.testing ? 'Stop test' : 'Test audio'}
    </button>
  </div>
}

function Summary({s}: {s: Session}) {
  const role = s.context.role.trim() || 'Software Engineer'
  function downloadReport() {
    downloadStudentReport({
      context:s.context, turns:s.turns, ai:s.online, elapsed:s.elapsed, startedAt:s.start,
      reportId:s.reportId, active:s.currentPlan, completed:s.completed,
    })
  }
  function save() {
    const feedback = s.online ? undefined : reviewInterview(s.turns)
    const lines = [role, timer(s.elapsed), '',
      ...s.turns.flatMap(({question,answer,review},i) => [
        (i+1)+'. '+question, answer || 'Skipped',
        ...(review ? [
          'AI feedback · '+review.verdict.replaceAll('_',' '),
          'Communication '+(review.communication ?? '–')+' · Technical '+(review.technical ?? '–')+' · Coding '+(review.coding ?? '–')+' (out of 4)',
          review.rationale,review.improvement,
        ] : []),'',
      ]),
      ...(feedback ? ['Practice notes',...feedback.highlights,...feedback.suggestions] :
        ['AI feedback is an estimate. Code has not been executed.'])]
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([lines.join('\n')], {type:'text/plain;charset=utf-8'}))
    link.download = 'interview-notes.txt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 3000)
  }
  return <main className="summary">
    <div className="result-heading">
      <h1>{s.completed ? 'Interview complete' : 'You left the interview'}</h1>
      <p>{s.context.name.trim() && <><bdi>{s.context.name.trim()}</bdi> · </>}{role} · {timer(s.elapsed)}</p>
    </div>
    <Progress turns={s.turns} context={s.context} ai={s.online} active={s.currentPlan}/>
    {s.turns.length > 0 && <details className="review-transcript">
      <summary>Transcript</summary>
      <div className="history">
        {s.turns.map(({question,answer},i) => <div key={i}><b>{i+1}. {question}</b><p>{answer || 'Skipped'}</p></div>)}
      </div>
    </details>}
    <div className="summary-actions">
      {s.turns.length > 0 && <button className="primary" onClick={downloadReport}><Download size={18}/>Download report</button>}
      <button className={s.turns.length ? 'secondary' : 'primary'} onClick={s.back}><ArrowLeft size={18}/>Back to setup</button>
      {s.turns.length > 0 && <button className="secondary" onClick={save}><Download size={18}/>Save notes</button>}
      {s.notes.trim() && <DownloadNotes value={s.notes}/>}
    </div>
    <div className="report-privacy">
      <span>{s.turns.length > 0 && 'Save your report before leaving. '}Back to setup keeps your name and documents.</span>
      <button onClick={s.newStudent}>Clear for next student</button>
    </div>
  </main>
}

function App() {
  const room = useRoom()
  return hosted ? <Admission key={room.code} room={room}/> : <Room key={room.code} room={room}/>
}

function Admission({room}: {room: ReturnType<typeof useRoom>}) {
  const [access, setAccess] = useState<'loading' | 'retry' | 'denied' | {available:boolean}>(room.code ? 'loading' : 'denied')
  useEffect(() => {
    if (!room.code) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      controller.abort()
      setAccess('retry')
    }, 20000)
    openRoom(controller.signal).then(info => {
      if (!controller.signal.aborted) setAccess(info ?? 'denied')
    }).catch(() => {
      if (!controller.signal.aborted) setAccess('retry')
    }).finally(() => window.clearTimeout(timeout))
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [room.code])
  if (typeof access === 'object') return <Room room={room} available={access.available}/>
  return <main className="admission" data-testid={access === 'denied' ? 'invite-required' : undefined}>
    <p className="meeting-title">{meetingTitle}</p>
    {access === 'loading' ? <p role="status">Opening your interview…</p> :
      access === 'retry' ? <><h1>Couldn’t reach the meeting</h1>
        <button className="primary" onClick={() => location.reload()}>Try again</button></> :
        <><h1>Interview access required</h1><p>Sign in with an authorized student account and open the mock interview from the placement portal.</p></>}
  </main>
}

function Room({room, available}: {room: ReturnType<typeof useRoom>; available?:boolean}) {
  const [modal, setModal] = useState<Modal>()
  const s = useSession(!!modal, available)
  function open(next?: Modal) {
    if (next) s.reviewPartial()
    setModal(next)
  }
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (s.phase === 'summary') {
      setModal(undefined)
      setExpanded(false)
    }
  }, [s.phase])
  useEffect(() => {
    function exit(e: KeyboardEvent) {
      if (e.key !== 'Escape' || modal || document.querySelector('dialog[open]')) return
      setExpanded(false)
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [modal])
  return <>
    {!expanded && !s.ongoing && <Header s={s} open={open} room={room}/>}
    {s.phase === 'summary' ? <Summary s={s}/> :
      <Call s={s} open={open} room={room} self={<SelfView s={s}/>} modalOpen={!!modal}
        expanded={expanded} labels={<PreviewLabels expanded={expanded} toggle={() => setExpanded(!expanded)}/>}
        devices={<Devices s={s} open={open}/>} setup={<Setup s={s} open={open}/>}/>}
    {s.notice && <div className="notice" role="alert">{s.notice}
      <IconButton label="Dismiss" action={() => s.notify('')}><X size={17}/></IconButton></div>}
    {modal && <Popover modal={modal} s={s} link={room.link} close={() => open(undefined)}/>}
  </>
}

document.title = meetingTitle
createRoot(document.getElementById('root')!).render(<App/>)
