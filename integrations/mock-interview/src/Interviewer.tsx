import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Speaker } from './media'
import type { Cue } from './api'
import { LipMesh } from './lipMesh'
import { mediaUrl } from './hosting'
import { videoPlayer } from './videoPlayer'
import type { Resolution, VideoQuality } from './videoQuality'
import { choreograph, poseAt, type Key, type MouthLibrary } from './articulation'

import { ReactionPlayer, type Attention, type Pose } from './reactionPlayer'

// Face landmarks use the full 960 × 564 capture. Both encodes trim 12 pixels at each edge vertically.
const cropY = 12

function jawLayer() {
  const patch = document.createElement('canvas')
  patch.width = 246
  patch.height = 168
  const pixels = patch.getContext('2d')
  if (!pixels) return null
  const surface = document.createElement('canvas')
  surface.width = 246
  surface.height = 168
  const ctx = surface.getContext('2d')
  if (!ctx) return null
  const mask = ctx.createLinearGradient(0, 0, surface.width, 0)
  mask.addColorStop(0, 'transparent')
  mask.addColorStop(.27, 'black')
  mask.addColorStop(.73, 'black')
  mask.addColorStop(1, 'transparent')
  ctx.fillStyle = mask

  return (source:HTMLVideoElement, base: CanvasRenderingContext2D, x: number, y: number, distance: number) => {
    const top = Math.round(y + 24)
    const left = Math.round(x - 123)
    const factor = source.videoWidth/960
    // Copy only the chin. The browser composites the rest of the native video directly.
    pixels.clearRect(0,0,patch.width,patch.height)
    pixels.drawImage(source,left*factor,(top-cropY)*factor,patch.width*factor,patch.height*factor,
      0,0,patch.width,patch.height)
    const offset = (h: number) => distance * Math.sin(Math.PI*h/surface.height)
    ctx.clearRect(0, 0, surface.width, surface.height)
    for (let h = 0; h < surface.height; h += 12) {
      ctx.drawImage(patch, 0, h, surface.width, 12, 0, h+offset(h), surface.width, 12.5+offset(h+12)-offset(h))
    }
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillRect(0, 0, surface.width, surface.height)
    ctx.globalCompositeOperation = 'source-over'
    base.drawImage(surface, left, top)
  }
}

/** The speaking and listening tracks share one continuous camera shot. */
export function Interviewer({ speaker, attention, quality, onResolution, player }: {
  speaker: Speaker; attention: Attention; quality: VideoQuality; onResolution: (height: Resolution) => void
  player: RefObject<ReturnType<typeof videoPlayer> | null>
}) {
  const requested = useRef(quality)
  const standby = useRef<HTMLVideoElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef(attention)
  useEffect(() => { input.current = attention }, [attention])
  const [limited, setLimited] = useState(false)

  useEffect(() => {
    const source = video.current!
    const layer = canvas.current!
    const context = layer.getContext('2d')
    const bendJaw = jawLayer()
    if (!context || !bendJaw) setLimited(true)
    // Overlay coordinates and source crop stay identical at both video resolutions.
    context?.translate(0,-cropY)
    const atlas = new Image()
    const controller = new AbortController()
    const reactions = new ReactionPlayer()
    reactions.load(controller.signal).catch(() => {
      if (!controller.signal.aborted) setLimited(true)
    })
    let painted = false
    let jawReady = false
    let lastMouth: ReturnType<typeof poseAt> | undefined
    let releasedAt: number | undefined
    let startedAt = 0
    let positions: Pose[] = []
    let library: MouthLibrary
    let mesh: LipMesh
    let lastCues: Cue[] | undefined
    let keys: Key[] = []
    atlas.src = mediaUrl('mouth.webp')
    const ready = Promise.all([
      fetch(mediaUrl('track.json'), { signal: controller.signal }).then(r => r.json()),
      fetch(mediaUrl('mouth.json'), { signal: controller.signal }).then(r => r.json()),
      atlas.decode(),
    ]).then(([data, manifest]) => {
      if (controller.signal.aborted) return
      positions = data
      library = manifest
      mesh = new LipMesh(atlas,library.frames.map(f => f.points),library.triangles)
      // The first atlas readback and mesh interpolation are substantially more
      // expensive than later frames. Do them while the first-frame poster is up.
      const vowel = Math.max(1,library.frames.findIndex(f => f.opening > 14))
      mesh.paint(0,vowel,.3)
      mesh.paint(0,vowel,.7)
    }).catch(() => {
      if (!controller.signal.aborted) setLimited(true)
    })

    function render(base:HTMLVideoElement, now: number, mediaTime: number) {
      if (!context || !bendJaw || !mesh || !positions.length) return
      const pose = positions[Math.min(positions.length-1, Math.max(0, Math.round(mediaTime*30)))]
      if (!jawReady) {
        // Allocate the video-to-canvas path before the first spoken syllable.
        // Clear the sample in the same paint so it never appears on the face.
        bendJaw(base, context, pose[0], pose[1], 0)
        context.clearRect(0,cropY,960,540)
        jawReady = true
      }
      if (layer.hidden) layer.hidden = false
      // A transparent overlay lets the GPU present the 1080p video without making
      // a full-frame canvas copy. Clear only after a previous face was painted.
      if (painted) {
        context.clearRect(0,cropY,960,540)
        painted = false
      }
      const t = speaker.time
      const cues = speaker.cues
      const speaking = t >= 0 && cues.length > 0
      const attention = input.current
      const reaction = reactions.draw(context, pose,
        speaking && attention.active ? {...attention, active:false} : attention, now, speaking)
      if (reaction) painted = true
      if (reaction?.kind !== layer.dataset.reaction) {
        if (reaction) layer.dataset.reaction = reaction.kind
        else delete layer.dataset.reaction
      }

      let blend: number
      if (speaking) {
        if (cues !== lastCues) {
          keys = choreograph(cues,library.frames)
          lastCues = cues
          startedAt = now
        }
        releasedAt = undefined
        blend = Math.min(1,(now-startedAt+16)/84)
        const mouth = poseAt(keys,t)
        mouth.jaw = .5*mouth.jaw + .25*(poseAt(keys,t-.032).jaw + poseAt(keys,t+.032).jaw)
        lastMouth = mouth
      } else {
        lastCues = undefined
        if (!lastMouth) return
        releasedAt ??= now
        blend = Math.max(0,1-(now-releasedAt+16)/100)
        if (blend === 0) {
          lastMouth = undefined
          return
        }
      }
      const [x,y,angle,scale] = reaction?.pose ?? pose
      const distance = lastMouth.jaw * blend
      // An interrupted nod already contributes its own lower face.
      if (distance > .2 && (!reaction || reaction.kind === 'blink')) {
        bendJaw(base, context, x, y, distance)
        painted = true
      }
      if (lastMouth.opacity * blend > .01) {
        painted = true
        context.save()
        context.translate(x, y)
        context.rotate(angle)
        context.scale(scale, scale)
        context.globalAlpha = lastMouth.opacity * blend
        context.drawImage(mesh.paint(lastMouth.a,lastMouth.b,lastMouth.mix),-88,-18)
        context.restore()
      }
    }

    const playback = videoPlayer(source,standby.current!,render,height => {
      // Video can start without mouth textures. Let the lobby wait for both
      // within its bounded preview timeout, even on a slow texture download.
      void ready.then(() => {
        if (!controller.signal.aborted) onResolution(height)
      })
    },() => setLimited(true))
    playback.preload(requested.current)
    function begin() {
      if (controller.signal.aborted || player.current) return
      player.current = playback
      playback.select(requested.current)
    }
    // A slow texture download must never stop the underlying video.
    const timeout = window.setTimeout(begin,1100)
    void ready.then(begin)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
      reactions.reset()
      playback.dispose()
      player.current = null
      context?.resetTransform()
    }
  }, [speaker,onResolution,player])

  useEffect(() => {
    requested.current = quality
    player.current?.select(quality)
  }, [quality,player])

  return <>
    <video ref={video} className="footage" muted loop playsInline
      poster={mediaUrl('interviewer-1080.jpg')} aria-label="AI interviewer"/>
    <video ref={standby} className="footage-standby" muted loop playsInline aria-hidden="true"/>
    <canvas ref={canvas} hidden width={960} height={540} className="footage" aria-hidden="true" />
    {limited && <span className="limited">Video animation unavailable</span>}
  </>
}
