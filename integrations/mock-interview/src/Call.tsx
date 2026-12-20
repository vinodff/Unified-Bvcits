import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AudioLines, Check, Mic, SendHorizontal, X } from 'lucide-react'
import { Interviewer } from './Interviewer'
import { MeetingPanel, type Panel, type useRoom } from './Meeting'
import { PrivateNotes, useExtras } from './CallExtras'
import { Controls } from './Controls'
import { Progress } from './Progress'
import type { Session } from './useSession'
import type { Open } from './Setup'

function Chat({s}: {s: Session}) {
  const feed = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const resumeEditing = useRef(false)
  useEffect(() => {
    if (s.phase === 'answering' && resumeEditing.current) {
      resumeEditing.current = false
      composer.current?.focus()
    }
  }, [s.phase])
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [s.turns])
  return <>
    <div className="chat-feed" ref={feed}>
      <p>{s.question || 'Send a message here to answer Alex in writing.'}</p>
      {s.turns.map(({answer}, i) => answer && <div key={i}>{answer}</div>)}
    </div>
    <div className="chat-compose">
      {s.phase === 'speaking' && <button onClick={s.interrupt}><Mic/>Answer now</button>}
      {s.phase === 'answering' ? <>
        {s.typing && s.mic.stream && <button onClick={() => s.setTyping(false)}><Mic/>Speak instead</button>}
        <form onSubmit={event => {
          event.preventDefault()
          if (s.draft.trim()) s.submit(s.draft)
        }}>
          <textarea ref={composer} aria-label="Your answer" placeholder="Type a message" maxLength={12000}
            onFocus={() => {
              if (s.listening) {
                resumeEditing.current = s.hasSpeech
                s.setTyping(true)
              }
            }}
            value={s.draft} onChange={event => {s.setTyping(true); s.setDraft(event.target.value)}}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }}/>
          <button aria-label="Send answer" title="Send answer" disabled={!s.draft.trim()}><SendHorizontal/></button>
        </form>
      </> : <p role="status">{s.phase === 'transcribing' ? 'Transcribing…' :
        s.failedReview ? 'Review unavailable' : s.clarifying ? 'Rephrasing the question…' : s.reviewing ? 'Reviewing your answer…' :
        s.phase === 'speaking' ? 'Alex is speaking' : 'Please wait…'}</p>}
    </div>
  </>
}

export function Call({s, open, room, self, modalOpen, expanded, labels, devices, setup}: {
  s: Session; open: Open; room: ReturnType<typeof useRoom>; self: ReactNode; modalOpen: boolean
  expanded: boolean; labels: ReactNode; devices: ReactNode; setup: ReactNode
}) {
  const [panel, setPanel] = useState<Panel>()
  const [gallery, setGallery] = useState(false)
  const [hideSelf, setHideSelf] = useState(false)
  const [fit, setFit] = useState(false)
  const extras = useExtras(s.ongoing)
  const previous = useRef(s.phase)
  const talking = s.phase === 'speaking' || s.acknowledging

  // Surface a recording that needs explicit confirmation, even after pausing for device settings.
  useEffect(() => {
    if (previous.current === 'transcribing' && s.phase === 'answering' && s.typing && s.draft) setPanel('Chat')
    previous.current = s.phase
  }, [s.phase, s.typing, s.draft])

  function changePanel(next?: Panel) {
    if (next === 'Chat' && panel !== 'Chat' && s.listening) s.setTyping(true)
    if (panel === 'Chat' && s.typing && !s.draft.trim()) s.setTyping(false)
    if (!next || panel === next) {
      const target = document.querySelector<HTMLButtonElement>('.meeting-actions button[aria-label="' + panel + '"]')
      const fallback = document.querySelector<HTMLButtonElement>('.meeting-actions button[aria-label="More"]')
      const trigger = target?.offsetWidth ? target : fallback
      trigger?.focus({preventScroll:true})
    }
    setPanel(panel === next ? undefined : next)
  }

  // Keep the same video, canvas and decoded textures mounted across Join.
  const live = s.ongoing
  return <main className={live ? 'call' : 'lobby' + (expanded ? ' expanded' : '')}>
    {live && <div className="sr-only" role="status">{talking ? 'Alex is speaking' :
      s.failedReview ? 'Review unavailable' : s.clarifying ? 'Alex is rephrasing the question' : s.reviewing ? 'Alex is reviewing your answer' :
      s.phase === 'transcribing' ? 'Transcribing your answer' :
        s.listening ? 'Listening' : s.phase === 'answering' ? 'Unmute or open Chat to answer' : 'Connecting'}</div>}
    {live && <Controls s={s} modalOpen={modalOpen} room={room} open={open} panel={panel} changePanel={changePanel}
      gallery={gallery} toggleGallery={() => {setGallery(!gallery); setHideSelf(false)}}
      hideSelf={hideSelf} toggleSelf={() => {setHideSelf(!hideSelf); setGallery(false)}}
      fit={fit} toggleFit={() => setFit(!fit)} extras={extras}/>}
    <div className={live ? 'meeting-body' : 'preview'}>
      <div className={live ? 'meeting-canvas' : 'preview-canvas'}>
        <div className={'stage' + (gallery ? ' gallery' : '') + (fit ? ' fit' : '')}
          data-phase={s.phase} data-turn={s.turns.length+1}>
          <div className={'host-tile' + (talking ? ' talking' : '')}>
            <Interviewer speaker={s.speaker} attention={s.attention} quality={s.quality}
              onResolution={s.setResolution} player={s.player}/>
            {live ? <div className="speaker-label">
              {talking && <AudioLines size={16} aria-label="Speaking"/>}
              Alex Morgan <span>{s.clarifying ? 'Rephrasing…' : s.reviewing ? 'Reviewing…' : 'AI interviewer'}</span>
            </div> : labels}
          </div>
          {!hideSelf && self}
          {extras.overlays}
        </div>
        {s.listening && !s.automatic && <button className="review-recording" onClick={s.doneTalking}>
          <Check size={16}/>Review answer</button>}
        {s.typing && panel !== 'Chat' && s.phase === 'answering' &&
          <button className="review-recording" onClick={() => changePanel('Chat')}>
            {s.draft ? 'Review answer in Chat' : 'Open Chat to answer'}</button>}
      </div>
      {!live && devices}
      {live && panel && <MeetingPanel panel={panel} s={s} close={() => changePanel()}>
        {panel === 'Progress' && <Progress turns={s.turns} context={s.context} ai={s.online} compact active={s.currentPlan}/>}
        {panel === 'Chat' && <Chat s={s}/>}
        {panel === 'Notes' && <PrivateNotes value={s.notes} onChange={s.setNotes}/>}
      </MeetingPanel>}
    </div>
    {!live && setup}
    {s.failedReview && <div className="ai-retry" role="alert">
      <span>{s.failedReview}</span>
      <button type="button" onClick={s.retryReview}>Retry AI review</button>
    </div>}
    {live && s.captions && (s.aside || s.question) && <p className="captions" aria-live="polite">{s.aside || s.question}</p>}
    {extras.error && <div role="alert" className="notice">{extras.error}
      <button className="icon" aria-label="Dismiss" onClick={extras.dismiss}><X size={17}/></button>
    </div>}
  </main>
}
