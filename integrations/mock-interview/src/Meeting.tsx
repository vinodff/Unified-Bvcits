import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Link2, Mic, MicOff, Video, VideoOff, X } from 'lucide-react'
import type { Session } from './useSession'
import { examId, mediaUrl } from './hosting'

export function useRoom() {
  return { code: examId, link: `${location.origin}/placement-portal/interview/${examId}` }
}

export function RoomLink({room, onFallback}: {room: ReturnType<typeof useRoom>; onFallback:()=>void}) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = window.setTimeout(() => setCopied(false), 3000)
    return () => window.clearTimeout(id)
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(room.link)
      setCopied(true)
    } catch {
      onFallback()
    }
  }
  return <div className="room-link">
    <button onClick={copy} aria-label="Copy meeting link" title="Copy interview link">
      <Link2 size={18}/><span className="room-label">Copy link</span>
      {copied ? <Check size={15}/> : <Copy size={15}/>}
    </button>
    {copied && <div role="status" className="link-status">Interview link copied.</div>}
  </div>
}

export type Panel = 'People' | 'Transcript' | 'Chat' | 'Notes' | 'Progress'

export function MeetingPanel({s, panel, close, children}: {s:Session; panel:Panel; close:()=>void; children?:ReactNode}) {
  const list = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  useEffect(() => {
    panelRef.current?.focus({preventScroll:true})
  }, [panel])
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [s.question, s.aside, panel])
  const Audio = s.mic.stream ? Mic : MicOff
  const Camera = s.camera.stream ? Video : VideoOff
  return <aside aria-label={panel} id="meeting-panel" className="meeting-panel" ref={panelRef} tabIndex={-1}>
    <div className="dialog-heading">
      <h2>{panel === 'Chat' ? 'Meeting chat' : panel}{panel === 'People' && ' (2)'}</h2>
      <button aria-label={'Close '+panel} className="icon" onClick={close}><X size={18}/></button>
    </div>
    {panel === 'People' ? <ul>
      <li>
        <img src={mediaUrl('interviewer.jpg')} alt=""/>
        <div>Alex Morgan<small>AI interviewer · {s.phase === 'speaking' ? 'Speaking' : s.phase === 'answering' ? 'Listening' : 'In meeting'}</small></div>
        <Mic size={16} aria-label="Microphone on"/><Video size={17} aria-label="Camera on"/>
      </li>
      <li>
        <span className="participant-initial">{s.context.name.trim().charAt(0).toUpperCase() || 'Y'}</span>
        <div>{s.context.name.trim() ? s.context.name.trim() + ' (You)' : 'You'}<small>Candidate{s.talking && ' · Speaking'}</small></div>
        <Audio size={16} aria-label={s.mic.stream ? 'Microphone on' : 'Microphone muted'}/>
        <Camera size={17} aria-label={s.camera.stream ? 'Camera on' : 'Camera off'}/>
      </li>
    </ul> : panel === 'Transcript' ? <div className="meeting-history" ref={list}>
      {s.turns.map(({question, answer}, i) => <div key={i}>
        <b>Alex Morgan</b><p>{question}</p>
        <b>You</b><p>{answer || 'Skipped'}</p>
      </div>)}
      <b>Alex Morgan</b><p>{s.question || 'Preparing question…'}</p>
      {s.aside && <p>{s.aside}</p>}
    </div> : children}
  </aside>
}
