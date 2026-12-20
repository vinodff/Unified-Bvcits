import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Hand, LockKeyhole, ScreenShareOff } from 'lucide-react'
import './extras.css'

function SharePreview({stream, stop}: {stream: MediaStream; stop: () => void}) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = video.current!
    element.srcObject = stream
    return () => { element.srcObject = null }
  }, [stream])
  return <div className="share-preview">
    <video ref={video} muted autoPlay playsInline aria-label="Screen preview"/>
    <div className="share-preview-bar">
      <span><LockKeyhole size={14}/> Only visible to you</span>
      <button type="button" onClick={stop}><ScreenShareOff size={16}/> Stop sharing</button>
    </div>
  </div>
}

export function useExtras(active: boolean) {
  const [hand, setHand] = useState(false)
  const [bubble, setBubble] = useState<{emoji:string; id:number}>()
  const [stream, setStream] = useState<MediaStream>()
  const [error, setError] = useState('')
  const current = useRef<MediaStream | undefined>(undefined)
  const generation = useRef(0)
  const pending = useRef(false)
  const shareSupported = typeof navigator.mediaDevices?.getDisplayMedia === 'function'

  const stopShare = useCallback(() => {
    generation.current++
    pending.current = false
    current.current?.getTracks().forEach(track => {
      track.onended = null
      track.stop()
    })
    current.current = undefined
    setStream(undefined)
  }, [])

  useEffect(() => {
    if (!active) {
      setHand(false)
      setError('')
      setBubble(undefined)
      return
    }
    window.addEventListener('pagehide', stopShare)
    return () => {
      window.removeEventListener('pagehide', stopShare)
      stopShare()
    }
  }, [active, stopShare])

  useEffect(() => {
    if (!bubble) return
    const id = window.setTimeout(() => setBubble(undefined), 2400)
    return () => window.clearTimeout(id)
  }, [bubble])

  async function toggleShare() {
    if (!active || pending.current) return
    if (current.current) return stopShare()
    if (!shareSupported) {
      setError('Your browser does not support screen sharing. Try a desktop browser.')
      return
    }
    setError('')
    pending.current = true
    const id = ++generation.current
    try {
      // Hint to supporting browsers to avoid capturing this meeting recursively.
      const options = {audio:false, video:true, selfBrowserSurface:'exclude'}
      const display = await navigator.mediaDevices.getDisplayMedia(options)
      const track = display.getVideoTracks()[0]
      // The picker may resolve after Leave or after a different interview starts.
      if (id !== generation.current || !track || track.readyState === 'ended') {
        display.getTracks().forEach(t => t.stop())
        return
      }
      current.current = display
      track.onended = stopShare
      setStream(display)
    } catch (err) {
      if (id !== generation.current) return
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError('Screen sharing didn’t start. Choose a window, tab or screen to preview it here.')
    } finally {
      if (id === generation.current) pending.current = false
    }
  }

  const overlays = active && <>
    {stream && <SharePreview stream={stream} stop={stopShare}/>}
    {hand && <button className="raised-hand" type="button" title="Lower your hand"
      aria-label="Lower your hand" onClick={() => setHand(false)}><Hand size={18}/></button>}
    {bubble && <span className="meeting-reaction" role="status" key={bubble.id}>{bubble.emoji}</span>}
  </>
  return {
    hand, toggleHand: () => setHand(value => !value),
    reaction: bubble?.emoji ?? '',
    react: (emoji:string) => setBubble({emoji, id: performance.now()}),
    sharing: !!stream, toggleShare, shareSupported, overlays, error, dismiss: () => setError(''),
  }
}

export function DownloadNotes({value}: {value: string}) {
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([value], {type:'text/plain;charset=utf-8'}))
    link.download = 'private-interview-notes.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 3000)
  }
  return <button className="secondary" type="button" disabled={!value.trim()} onClick={download}>
    <Download size={16}/> Download private notes</button>
}

export function PrivateNotes({value, onChange}: {value: string; onChange: (s: string) => void}) {
  return <div className="private-notes">
    <p><LockKeyhole size={15}/> Only visible to you. You can also download these notes after the call.</p>
    <textarea aria-label="Private notes" placeholder="Take notes here…" value={value}
      onChange={event => onChange(event.target.value)}/>
    <DownloadNotes value={value}/>
  </div>
}
