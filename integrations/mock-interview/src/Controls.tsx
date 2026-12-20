import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Captions, Check, ChevronDown, CircleHelp, Ellipsis, Expand, Eye, EyeOff, GalleryHorizontal,
  Hand, LayoutGrid, Link2, LoaderCircle, Maximize, MessageSquareText, Mic, MicOff, Minimize,
  NotebookPen, Phone, RotateCcw, Scaling, ScreenShare, ScreenShareOff, ScrollText, Settings,
  ShieldCheck, SkipForward, Smile, Users, Video, VideoOff,
} from 'lucide-react'
import { hosted } from './hosting'
import { ProgressBadge } from './Progress'
import type { Panel, useRoom } from './Meeting'
import type { Session } from './useSession'
import type { Open } from './Setup'
import type { useExtras } from './CallExtras'

type Popup = 'More' | 'View' | 'React'
type ControlsProps = {
  s: Session; room: ReturnType<typeof useRoom>; open: Open; modalOpen: boolean
  panel?: Panel; changePanel: (next?: Panel) => void
  gallery: boolean; toggleGallery: () => void; fit: boolean; toggleFit: () => void
  hideSelf: boolean; toggleSelf: () => void; extras: ReturnType<typeof useExtras>
}
const reactions = [['Like','👍'],['Love','❤️'],['Applause','👏'],['Laugh','😆'],['Surprised','😮']]

function Tool({label, action, children, title = label, pressed, expanded, controls, className = ''}: {
  label: string; action: () => void; children: ReactNode; title?: string
  pressed?: boolean; expanded?: boolean; controls?: string; className?: string
}) {
  return <button className={'meeting-tool ' + className} aria-label={title} title={title}
    aria-pressed={pressed} aria-expanded={expanded}
    aria-controls={expanded ? controls : undefined}
    onClick={action}>
    {children}<span>{label}</span>
  </button>
}

function Device({s, open, audio = false}: {s:Session; open:Open; audio?:boolean}) {
  const device = audio ? s.mic : s.camera
  const enabled = !!device.stream
  const name = audio ? 'microphone' : 'camera'
  const action = (device.pending ? 'Cancel ' : enabled ? 'Turn off ' : 'Turn on ') + name
  const Icon = device.pending ? LoaderCircle : audio ? (enabled ? Mic : MicOff) : (enabled ? Video : VideoOff)
  const settings = audio ? 'Microphone settings' : 'Camera settings'
  function toggle() {
    if (audio && !enabled && !device.pending) {
      if (hosted && !s.cartesia) return open('consent')
      s.setTyping(false)
    }
    device.toggle()
  }
  return <div className="meeting-device">
    <Tool label={audio ? 'Mic' : 'Camera'} title={action} action={toggle} pressed={enabled}>
      <Icon className={device.pending ? 'spin' : ''}/>
    </Tool>
    <button className="device-options" aria-label={settings} title={settings}
      onClick={() => open(audio ? 'audio' : 'video')}><ChevronDown size={15}/></button>
  </div>
}

export function Controls({s, open, room, panel, changePanel, gallery, toggleGallery, fit, toggleFit,
  hideSelf, toggleSelf, modalOpen, extras}: ControlsProps) {
  const [popup, setPopup] = useState<Popup>()
  const [full, setFull] = useState(!!document.fullscreenElement)
  const bar = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const handName = extras.hand ? 'Lower hand' : 'Raise hand'

  useEffect(() => {
    function fullscreen() {setFull(!!document.fullscreenElement)}
    document.addEventListener('fullscreenchange', fullscreen)
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen)
      if (document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])
  useEffect(() => {
    function close(event: PointerEvent) {
      if (event.target instanceof Element && !event.target.closest('.meeting-dropdown, .popup-trigger')) setPopup(undefined)
    }
    function keyboard(event: KeyboardEvent) {
      if (modalOpen || event.key !== 'Escape') return
      if (popup) {
        setPopup(undefined)
        opener.current?.focus()
      } else if (panel) changePanel()
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', keyboard)
    }
  }, [modalOpen, popup, panel, changePanel])
  useEffect(() => {
    if (!popup) return
    const area = bar.current
    opener.current = area?.querySelector<HTMLButtonElement>('.popup-trigger[aria-expanded=true]') ?? null
    area?.querySelector<HTMLButtonElement>('.meeting-dropdown button:not(:disabled):not(.compact-item)')?.focus({preventScroll:true})
  }, [popup])

  function toggle(next: Popup) {setPopup(popup === next ? undefined : next)}
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(room.link)
      s.notify('Meeting link copied.')
    } catch {open('link')}
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {s.notify('Full screen is unavailable in this browser.')}
  }
  function panelButton(name: Panel, icon: ReactNode, className = '') {
    return <Tool label={name} className={className} controls="meeting-panel" pressed={panel === name} expanded={panel === name}
      action={() => {setPopup(undefined); changePanel(name)}}>{icon}</Tool>
  }
  function trigger(name: Popup, icon: ReactNode, className = '') {
    return <Tool label={name} className={'popup-trigger ' + className} controls="meeting-dropdown" expanded={popup === name}
      action={() => toggle(name)}>{icon}</Tool>
  }

  const layoutOptions = <>
    <button onClick={toggleGallery}>{gallery ? <GalleryHorizontal/> : <LayoutGrid/>}
      {gallery ? 'Speaker view' : 'Gallery view'}</button>
    {popup === 'View' && <>
      <button onClick={toggleSelf}>{hideSelf ? <Eye/> : <EyeOff/>}{hideSelf ? 'Show self view' : 'Hide self view'}</button>
      <button onClick={toggleFit}>{fit ? <Expand/> : <Scaling/>}{fit ? 'Fill frame' : 'Fit to frame'}</button>
    </>}
    {document.fullscreenEnabled && <button onClick={toggleFullscreen}>
      {full ? <Minimize/> : <Maximize/>}{full ? 'Exit full screen' : 'Full screen'}</button>}
  </>
  const time = [Math.floor(s.elapsed/60), s.elapsed%60].map(n => String(n).padStart(2,'0')).join(':')
  return <div className="meeting-bar" role="group" aria-label="Meeting controls" ref={bar}>
    <div className="meeting-time"><ShieldCheck size={19}/><time>{time}</time></div>
    <div className="meeting-actions">
      {panelButton('Progress', <ProgressBadge turns={s.turns}/>, 'progress-action')}
      {panelButton('Chat', <MessageSquareText/>)}
      {panelButton('People', <><Users/><sup>2</sup></>)}
      <Tool className="wide-action" label={extras.hand ? 'Lower' : 'Raise'} title={handName}
        action={extras.toggleHand} pressed={extras.hand}><Hand/></Tool>
      {trigger('React', <Smile/>)}
      {trigger('View', <LayoutGrid/>, 'wide-action')}
      {panelButton('Notes', <NotebookPen/>, 'notes-action')}
      {trigger('More', <Ellipsis/>)}
      {popup && <div id="meeting-dropdown" className={'meeting-dropdown popup-' + popup} role="group" aria-label={popup + ' options'}
        onClick={event => {
          if (event.target instanceof Element && event.target.closest('button')) {
            opener.current?.focus({preventScroll:true})
            setPopup(undefined)
          }
        }}>
        {popup === 'React' && reactions.map(([label, emoji]) =>
          <button key={label} aria-label={label} title={label} onClick={() => extras.react(emoji)}>{emoji}</button>)}
        {popup === 'View' && layoutOptions}
        {popup === 'More' && <>
          {s.phase === 'speaking' && panel !== 'Chat' && <button onClick={s.interrupt}><Mic/>Answer now</button>}
          {s.phase === 'answering' && <>
            <button disabled={s.hasSpeech} onClick={() => void s.replay()}><RotateCcw/>Replay question</button>
            {s.online && <button disabled={s.hasSpeech || !!s.draft.trim()} onClick={s.clarify}><CircleHelp/>Explain question</button>}
            {s.listening && s.automatic && <button onClick={s.doneTalking}><Check/>Done speaking</button>}
            <button onClick={() => s.submit('')}><SkipForward/>Skip question</button>
          </>}
          <button onClick={() => s.setCaptions(!s.captions)}><Captions/>{s.captions ? 'Hide captions' : 'Show captions'}</button>
          <button onClick={() => changePanel('Transcript')}><ScrollText/>Transcript</button>
          <button className="compact-item" onClick={extras.toggleHand}><Hand/>{handName}</button>
          <button className="compact-notes" onClick={() => changePanel('Notes')}><NotebookPen/>Notes</button>
          <hr/>
          {layoutOptions}
          <button className="compact-item" onClick={toggleSelf}>{hideSelf ? <Eye/> : <EyeOff/>}{hideSelf ? 'Show self view' : 'Hide self view'}</button>
          <button className="compact-item" onClick={toggleFit}><Scaling/>{fit ? 'Fill frame' : 'Fit to frame'}</button>
          <button onClick={copyLink}><Link2/>Copy meeting link</button>
          <hr/>
          <button onClick={() => open('settings')}><Settings/>Settings</button>
          <button onClick={() => open('help')}><CircleHelp/>Help</button>
        </>}
      </div>}
    </div>
    <div className="meeting-devices">
      <Device s={s} open={open}/>
      <Device s={s} open={open} audio/>
      <Tool label={extras.sharing ? 'Stop' : 'Share'} title={extras.sharing ? 'Stop screen preview' : 'Share'}
        pressed={extras.sharing} action={extras.toggleShare}>{extras.sharing ? <ScreenShareOff/> : <ScreenShare/>}</Tool>
      <button aria-label="End interview" className="leave-call" title="Leave" onClick={s.finish}>
        <Phone size={19}/><span>Leave</span>
      </button>
    </div>
  </div>
}
