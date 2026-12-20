import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, BriefcaseBusiness, Check, ChevronDown, FileText, Headphones, Languages, LoaderCircle,
  LockKeyhole, MessageSquareText, Mic, Paperclip, Upload, Video, X } from 'lucide-react'
import type { Session } from './useSession'
import { explain, request } from './api'
import { hosted } from './hosting'

export type Modal = 'settings' | 'help' | 'resume' | 'audio' | 'video' | 'link' | 'consent'
const fileLimit = hosted ? 4 : 5
export type Open = (modal: Modal) => void

const roles = ['Software Engineer', 'Frontend Developer', 'Data Analyst', 'Product Manager', 'UX Designer',
  'Machine Learning Engineer', 'Marketing Associate', 'Business Analyst', 'Software Engineering Intern']

function RoleInput({ s }: {s: Session}) {
  const [expanded, expand] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function dismiss() {
    expand(false)
    trigger.current?.focus({preventScroll:true})
  }
  function change(role: string) { s.setContext(old => ({ ...old, role })) }
  return <div className="field">
    <label htmlFor="role">Job role</label>
    <div className="role-select" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) expand(false)
    }} onKeyDown={e => {if (expanded && e.key === 'Escape') dismiss()}}>
      <BriefcaseBusiness size={18}/>
      <input id="role" value={s.context.role} maxLength={65} placeholder="Software Engineer"
        onChange={e => {change(e.target.value); expand(false)}} onFocus={e => e.target.select()}/>
      <button ref={trigger} type="button" aria-expanded={expanded} aria-controls={expanded ? 'job-roles' : undefined}
        aria-label="Show job roles" onClick={() => expand(!expanded)}>
        <ChevronDown size={18}/>
      </button>
      {expanded && <div id="job-roles" className="roles">
        {roles.map(role => <button type="button" key={role} onClick={() => {change(role); dismiss()}}>
          {role}{s.context.role === role && <Check size={16}/>}</button>)}
      </div>}
    </div>
  </div>
}

export function Setup({ s, open }: {s: Session; open: Open}) {
  const file = useRef<HTMLInputElement>(null)
  const [filename, setFilename] = useState('')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')

  async function upload(doc?: File) {
    if (!doc || busy) return
    setError('')
    if (doc.size > fileLimit*1024*1024) return setError('Choose a file up to ' + fileLimit + ' MB.')
    const type = doc.name.split('.').pop()?.toLowerCase()
    if (!type || !['pdf','docx','txt'].includes(type)) return setError('Choose a PDF, DOCX or TXT file.')
    setBusy(true)
    try {
      const {text} = await request<{text: string}>('document?type=' + type, doc)
      s.setContext(old => ({ ...old, resume: text }))
      setFilename(doc.name)
    } catch (err) {
      setError(explain(err))
    } finally {
      setBusy(false)
    }
  }
  return <form className="setup" onSubmit={e => { e.preventDefault(); if (!busy && !hosted) s.join() }}>
    <div className="intro">
      <h1>Join your interview</h1>
      <div className="meta"><MessageSquareText size={16}/> {hosted && s.options.available ? 'AI feedback' : 'Adaptive interview'} <i/> <Languages size={17}/> English</div>
    </div>
    <div className="field">
      <div className="label-row"><label htmlFor="report-name">Name for greeting and report</label><span className="optional">Optional</span></div>
      <input id="report-name" autoComplete="off" maxLength={55} value={s.context.name}
        placeholder="Name or student alias" onChange={e => s.setContext({...s.context,name:e.target.value})}/>
    </div>
    <RoleInput s={s}/>
    <div className="field">
      <div className="label-row">
        <span>Resume</span>
        <button type="button" className="subtle" disabled={busy} onClick={() => {setError(''); open('resume')}}>
          {s.context.resume ? 'Review text' : 'Paste text'}
        </button>
      </div>
      {s.context.resume
        ? <div className="file-row"><FileText size={21}/><span>{filename || 'Resume added'}</span>
            <button type="button" aria-label="Remove resume" onClick={() => {
              s.setContext({...s.context, resume:''}); setFilename('')
            }}><X size={18}/></button>
          </div>
        : <button type="button" className={'dropzone' + (drag ? ' over' : '')} disabled={busy}
            onClick={() => file.current?.click()}
            onDragOver={e => {e.preventDefault(); setDrag(true)}} onDragLeave={() => setDrag(false)}
            onDrop={e => {e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files[0])}}>
            <span className="upload-icon">{busy ? <LoaderCircle className="spin"/> : <Upload size={20}/>}</span>
            <span>{busy ? 'Reading resume…' : 'Upload resume'}<small>PDF, DOCX or TXT up to {fileLimit} MB{hosted ? ' · Parsed on server' : ''}</small></span>
          </button>}
      <input hidden ref={file} type="file" aria-label="Resume file" accept=".pdf,.docx,.txt" onChange={e => {
        void upload(e.target.files?.[0]); e.target.value=''
      }}/>
      {error && <span role="alert" className="error">{error}</span>}
    </div>
    <div className="field">
      <div className="label-row"><label htmlFor="job">Job description</label><span className="optional">Optional</span></div>
      <textarea id="job" rows={3} maxLength={30000} placeholder="Paste the job description here…"
        value={s.context.job} onChange={e => s.setContext({...s.context, job:e.target.value})}/>
    </div>
    {s.cartesiaAvailable && <label className="check">
      <input type="checkbox" aria-label="Cartesia voice and transcription" aria-describedby="cartesia-details" checked={s.cartesia} disabled={s.testing}
        onChange={e => s.setCartesia(e.target.checked)}/>
      <span>{hosted ? 'Answer aloud with Cartesia' : 'Cartesia voice and transcription'}<small id="cartesia-details">Sends question text and microphone audio to Cartesia. {hosted ? 'Leave off to type your answers in Chat.' : 'Your video stays on this device.'}</small></span>
    </label>}
    {hosted ? <div className="ai-choice">
      <p id="ai-disclosure">{s.checkingAI ? 'Checking AI availability…' : s.options.available
        ? 'For AI feedback and follow-ups, Vercel sends your role, résumé and job excerpts, questions, answers and relevant earlier exchanges to NVIDIA, OpenAI or Google. Providers may retain them to improve models. Omit sensitive details.'
        : 'AI review is unavailable. Reload to try again or practice without scoring.'}</p>
      <div>
        <button type="button" className="primary join" aria-describedby="ai-disclosure"
          disabled={busy || s.preparingVideo || !s.options.available} onClick={() => s.join(true)}>
          Join with AI {s.preparingVideo ? <LoaderCircle aria-hidden="true" className="spin" size={18}/> : <ArrowRight size={17}/>}
        </button>
        <button type="button" className="basic-join" disabled={busy || s.preparingVideo}
          onClick={() => s.join(false)}>Practice without AI</button>
      </div>
    </div> : <button disabled={busy || s.preparingVideo} className="primary join" type="submit">Join now
      {s.preparingVideo ? <LoaderCircle aria-hidden="true" className="spin" size={18}/> : <ArrowRight size={20}/>}
    </button>}
    <div className="privacy"><LockKeyhole size={14}/> {s.cartesia && s.online ? 'Cartesia and AI questions enabled' :
      s.cartesia ? 'Cartesia enabled · Video stays local' :
      s.online ? 'AI scoring enabled · Video stays on this device' : hosted ? 'Individual session · Camera stays on your device' : 'Private session · No recordings saved'}</div>
  </form>
}

function Dialog({title,close,children}: {title:string; close:()=>void; children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={close}
    onClick={e => {if (e.target === ref.current) close()}}>
    <div className="dialog-body">
      <div className="dialog-heading"><h2 id="modal-title">{title}</h2>
        <button aria-label="Close" onClick={close} className="icon"><X size={21}/></button>
      </div>
      {children}
    </div>
  </dialog>
}

function Preferences({s, modal}: {s: Session; modal: Modal}) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    void navigator.mediaDevices?.enumerateDevices().then(setDevices).catch(() => setDevices([]))
  }, [s.camera.stream, s.mic.stream])

  return <>
    {s.phase === 'lobby' && modal === 'settings' && <label className="field">Your name
      <input maxLength={55} placeholder="How should we address you?" value={s.context.name}
        onChange={e => s.setContext({...s.context, name:e.target.value})}/>
    </label>}
    {(['audio', 'video'] as const).filter(kind => modal === 'settings' || modal === kind).map(kind => {
      const input = kind === 'audio' ? s.mic : s.camera
      const title = kind === 'audio' ? 'Microphone' : 'Camera'
      return <label className="field" key={kind}>
        <span className="device-label">{kind === 'audio' ? <Mic size={16}/> : <Video size={17}/>}{title}</span>
        <select value={input.selected} onChange={e => input.select(e.target.value)}>
          <option value="">System default</option>
          {devices.filter(d => d.kind === kind+'input' && d.deviceId).map((d,i) =>
            <option key={d.deviceId} value={d.deviceId}>{d.label || title + ' ' + (i+1)}</option>)}
        </select>
      </label>
    })}
    {modal !== 'settings' && <p>Turn the device on to give the browser permission to list all available inputs.</p>}
    {modal !== 'audio' && <label className="field">
      <span>Interviewer video quality</span>
      <select aria-label="Interviewer video quality" value={s.quality} onChange={event => {
        const value = event.target.value
        if (value === 'auto' || value === '1080' || value === '720') s.setQuality(value)
      }}>
        <option value="auto">Auto{ s.resolution ? ' · ' + s.resolution + 'p' : '' }</option>
        <option value="1080">1080p · Full HD</option>
        <option value="720">720p · HD</option>
      </select>
      <small className="optional">Auto uses Full HD when playback and your connection allow it.</small>
    </label>}
    {s.phase === 'lobby' && modal === 'settings' && <>
      <label className="check"><input type="checkbox" checked={s.automatic} onChange={e => s.setAutomatic(e.target.checked)}/>
        <span>Hands-free answers<small>Submit after a short pause. Turn this off to review the transcript before sending each answer.</small></span>
      </label>
      {!hosted && <label className="check"><input type="checkbox" checked={s.online} disabled={!s.options.available}
        onChange={e => s.setOnline(e.target.checked)}/>
        <span>AI interview and scoring<small>{s.options.available
          ? 'Sends your role, resume and job excerpts, questions and answers to ' + s.options.provider + ', which may forward them to a cloud model. Leave off for local practice.'
          : 'Using local questions. To enable a model provider, configure it on the interview server.'}</small></span>
      </label>}
    </>}
  </>
}

export function Popover({modal, s, link, close}: {modal: Modal; s: Session; link:string; close:()=>void}) {
  const [text,setText] = useState(s.context.resume)
  const titles = {help:'How to practice', settings:'Settings', resume:'Resume text', audio:'Audio settings',
    video:'Video settings', link:'Meeting link', consent:'Answer with your microphone'}
  return <Dialog title={titles[modal]} close={close}>
    {modal === 'consent' ? <>
      {s.cartesiaAvailable ? <>
        <p>Cartesia will receive the question text, short audio clips while you speak and your complete spoken answers. Your video stays on this device.</p>
        <button className="primary" onClick={() => {
          if (s.ongoing && window.AudioContext) s.speaker.unlock()
          s.setCartesia(true)
          s.setTyping(false)
          s.mic.toggle()
          close()
        }}>Enable Cartesia and microphone</button>
      </> : <p>Voice transcription is unavailable. You can still type your answers.</p>}
      <button className="secondary" onClick={close}>Keep typing</button>
    </> : modal === 'link' ? <>
      <p>{hosted ? 'Share this full link only with students you invite. Each opens an independent interview.' : 'Copy this link to open a new practice session on this computer.'}</p>
      <input aria-label="Meeting link" readOnly value={link} autoFocus onFocus={e => e.target.select()}/>
      <button className="primary" onClick={close}>Done</button>
    </> : modal === 'help' ? <div className="help">
      <h3><Paperclip size={17}/> Tailor the questions</h3>
      <p>Choose a job role or type your own. Add a resume and job description to practice questions about relevant skills. Both are optional.</p>
      <h3><Headphones size={18}/> Practice out loud</h3>
      <p>Turn on your microphone and wait for the interviewer to finish. A pause of about one second sends your answer in hands-free mode. Use Chat to type an answer. Open More to replay, skip or turn on captions.</p>
      <p>Ask “Could you explain the question?” for a simpler version during an AI interview. Say “I need more time” for 15 seconds to think. You can answer sooner. These requests and silence checks never count as answers.</p>
      <p>The AI interviewer uses prerecorded footage and a synthetic voice. He reacts to pauses and English phrases in your spoken or typed answers.</p>
      <p>Your camera stays in your browser. {hosted ? 'Your device reads the questions using its speech service unless you choose Cartesia. Uploaded files are processed on the interview server. Paste relevant text to avoid uploading a document.' : 'Speech runs locally unless you select Cartesia before joining.'} Cartesia receives questions, short microphone clips and your full spoken answers when enabled.</p>
      <p>With no job title, you’ll practice for a Software Engineer role. For AI feedback, {hosted ? 'choose Join with AI' : 'enable AI interview and scoring in Settings'}. Open Progress and select a question number to see its review and a suggested improvement. The model can make mistakes and does not run code.</p>
    </div> : modal === 'resume' ? <>
      <textarea aria-label="Resume text" rows={9} maxLength={30000} placeholder="Paste your resume here…" value={text}
        onChange={e => setText(e.target.value)}/>
      <button className="primary" disabled={!text.trim()} onClick={() => {
        s.setContext({...s.context, resume:text.trim()}); close()
      }}>Use resume</button>
    </> : <>
      <Preferences s={s} modal={modal}/>
      <button className="primary" onClick={close}>Done</button>
    </>}
  </Dialog>
}
