import { Listener, SpeechBlinks, type Reaction } from './listener'
import { mediaUrl } from './hosting'

export type Attention = Omit<Parameters<Listener['update']>[0], 'now'>
export type Pose = [number, number, number, number]
type Take = { id: string; poses: Pose[] }
type Recordings = Record<Reaction, Take[]>
type Playing = {
  take: Take; kind: Reaction; video: HTMLVideoElement
  started: number; stop?: number; failed?: boolean; callback?: number; presented?: number
  index: number; firstFrame?: number; lastFrame: number; opacity: number; decodedAt?: number
}
const FPS = 30
const RELEASE_MS = 180

function eased(t: number) {
  t = Math.min(1, Math.max(0, t))
  return t*t*(3-2*t)
}

function poseDistance([x,y,roll,scale]: Pose, base: Pose) {
  return Math.hypot((x-base[0])/70, (y-base[1])/42, (roll-base[2])/.10, (scale-base[3])/.075)
}

/** The expensive normalization and mask pass runs only on new decoded frames. */
function compositor(blink: boolean) {
  const rx = blink ? 128 : 268
  const ry = blink ? 35 : 336
  const cy = blink ? -93 : -85
  const layer = document.createElement('canvas')
  layer.width = 2*rx
  layer.height = 2*ry
  const context = layer.getContext('2d')
  if (!context) return
  const ctx = context
  const mask = document.createElement('canvas')
  mask.width = layer.width
  mask.height = layer.height
  const matte = mask.getContext('2d')
  if (!matte) return
  matte.translate(rx,ry)
  // The two eye masks sit inside the lenses, so a blink never swaps the
  // bridge of the glasses, the brows, the hairline or the speaking mouth.
  for (const offset of blink ? [-55,67] : [0]) {
    matte.save()
    matte.translate(offset,0)
    matte.scale(blink ? 53 : rx,ry)
    const feather = matte.createRadialGradient(0,0,blink ? .48 : .7,0,0,1)
    feather.addColorStop(0,'black')
    feather.addColorStop(1,'transparent')
    matte.fillStyle = feather
    matte.fillRect(-1,-1,2,2)
    matte.restore()
  }

  function capture(video: HTMLVideoElement, pose: Pose) {
    const [x,y,roll,scale] = pose
    ctx.clearRect(0,0,layer.width,layer.height)
    ctx.save()
    ctx.translate(rx,ry-cy)
    ctx.scale(1/scale, 1/scale)
    ctx.rotate(-roll)
    ctx.drawImage(video,-x,-y)
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(mask,0,0)
    ctx.restore()
  }

  function paint(output: CanvasRenderingContext2D, poses: Pose[], index: number, base: Pose, alpha: number) {
    const [x,y,roll,scale] = poses[index]
    const [bx,by,angle,size] = base
    // Remove drift between the endpoints while preserving the actual nod or
    // tilt in between. Both ends meet the base pose as they dissolve.
    const start = poses[0], end = poses[poses.length-1]
    const progress = eased(index / Math.max(1,poses.length-1))
    const anchor = (axis: number) => start[axis] + (end[axis]-start[axis])*progress
    const move = blink ? 0 : eased(alpha)
    output.save()
    const dx = move*18*Math.tanh((x-anchor(0))/18)
    const dy = move*32*Math.tanh((y-anchor(1))/32)
    const turn = move*.06*Math.tanh((roll-anchor(2))/.06)
    output.translate(bx+dx,by+dy)
    output.rotate(angle+turn)
    const zoom = size + move*.035*Math.tanh((scale-anchor(3))/.035)
    output.scale(zoom,zoom)
    output.globalAlpha = alpha
    output.drawImage(layer,-rx,cy-ry)
    output.restore()
    // During interruption the lips should follow the blended head, not the hidden base pose.
    return [bx+alpha*dx, by+alpha*dy, angle+alpha*turn, size+alpha*(zoom-size)] as Pose
  }
  return {capture, paint}
}

export class ReactionPlayer {
  private clips?: Recordings
  private listener = new Listener()
  private blinks = new SpeechBlinks()
  private previousPose?: Pose
  private face = compositor(false)
  private eyes = compositor(true)
  private recent = new Map<Reaction, string[]>()
  private current?: Playing
  private next?: Reaction
  private idleAt = Infinity
  private pollAt = 0
  private turn?: number

  async load(signal: AbortSignal) {
    const response = await fetch(mediaUrl('listening.json'), {signal})
    if (!response.ok) throw new Error('Listening footage unavailable')
    this.clips = await response.json()
  }

  private play(kind: Reaction, now: number, base: Pose) {
    const clips = this.clips?.[kind]
    if (!clips?.length) return
    // Prefer a similar head angle and distance at each cut. Leaving at least
    // two choices when possible avoids a predictable cycle through all takes.
    const last = this.recent.get(kind) ?? []
    let take: Take | undefined
    let best = Infinity
    for (const clip of clips) {
      if (last.includes(clip.id) || !clip.poses.length) continue
      const poses = clip.poses
      const score = .65*poseDistance(poses[0],base) + .35*poseDistance(poses[poses.length-1],base) + Math.random()*1.4
      if (score < best) {take = clip; best = score}
    }
    if (!take) return
    const avoid = Math.min(clips.length-1, Math.max(1,Math.floor(clips.length/2)))
    this.recent.set(kind, [take.id,...last].slice(0, avoid))
    const video = document.createElement('video')
    const item: Playing = {kind, video, take, started:now, index:-1, lastFrame:now, opacity:0}
    this.current = item
    video.muted = true
    video.playsInline = true
    video.src = mediaUrl('listening/' + take.id + '.mp4')
    video.onerror = () => { item.failed = true }
    if (typeof video.requestVideoFrameCallback === 'function') {
      const presented: VideoFrameRequestCallback = (now, metadata) => {
        if (this.current !== item) return
        item.presented = metadata.mediaTime
        item.decodedAt = now
        item.callback = video.requestVideoFrameCallback(presented)
      }
      item.callback = video.requestVideoFrameCallback(presented)
    }
    video.play().catch(() => { item.failed = true })
  }

  private release() {
    if (!this.current) return
    const {video, callback} = this.current
    if (callback !== undefined) video.cancelVideoFrameCallback(callback)
    video.onerror = null
    video.pause()
    video.removeAttribute('src')
    video.load()
    this.current = undefined
  }

  reset() {
    this.release()
    this.next = undefined
    this.turn = undefined
    this.listener = new Listener()
    this.blinks = new SpeechBlinks()
    this.previousPose = undefined
  }

  draw(ctx: CanvasRenderingContext2D, pose: Pose, input: Attention, now: number, speaking = false) {
    if (!this.face || !this.eyes || !this.clips) return
    const listening = input.active && !speaking
    const steady = this.previousPose && poseDistance(this.previousPose,pose) < .10 && pose[1] < 376
    this.previousPose = pose
    if (!listening || input.turn !== this.turn) {
      if (this.turn !== undefined) {
        this.turn = undefined
        this.next = undefined
        this.listener.update({...input, active:false, now})
        if (this.current && this.current.kind !== 'blink') this.current.stop ??= now
      }
      if (listening) {
        this.turn = input.turn
        this.idleAt = now + 400 + Math.random()*450
        this.pollAt = now
      }
    }
    if (listening && now >= this.pollAt) {
      this.pollAt = now + 80
      const event = this.listener.update({...input, now})
      if (event) {
        this.next = event
        if (this.current && this.current.kind !== 'blink') this.current.stop ??= now
      }
    }
    const old = this.current
    if (old && (old.failed || old.video.ended || now-old.started > old.take.poses.length/FPS*1000+1300 ||
        (old.index >= 0 && now-old.lastFrame > 200))) old.stop ??= now
    if (old?.stop !== undefined && (!old.opacity || now-old.stop >= RELEASE_MS)) {
      this.release()
      this.idleAt = now + 700 + Math.random()*1500
    }
    const blink = this.blinks.update(now, speaking, !!steady && !this.current)
    if (blink) this.play('blink', now, pose)
    if (!this.current && listening && (this.next || now >= this.idleAt)) {
      this.play(this.next ?? 'attentive', now, pose)
      this.next = undefined
    }
    const item = this.current
    if (!item) return
    const {kind, take, video, stop} = item
    const layer = kind === 'blink' ? this.eyes : this.face
    // During a stall or cancellation, dissolve the last good patch over the live base.
    // Neither a missing frame nor a late decoder callback can flash the bare base.
    if (stop === undefined && video.readyState >= 2) {
      const stale = item.decodedAt === undefined || now-item.decodedAt > 2*1000/FPS
      const frame = item.presented === undefined || stale ? Math.floor(video.currentTime*FPS) : Math.round(item.presented*FPS)
      const index = Math.max(0, Math.min(take.poses.length-1, frame))
      if (index > item.index) {
        layer.capture(video, take.poses[index])
        item.index = index
        item.firstFrame ??= now
        item.lastFrame = now
      }
    }
    if (item.firstFrame === undefined) return
    let alpha = item.opacity
    if (stop === undefined) {
      const fade = kind === 'blink' ? 165 : 280
      const remaining = (take.poses.length-1-item.index)*1000/FPS
      item.opacity = alpha = eased(Math.min(now-item.firstFrame, remaining)/fade)
    } else {
      alpha *= 1-eased((now-stop)/RELEASE_MS)
    }
    if (alpha <= .001) return
    return {kind, pose:layer.paint(ctx, take.poses, item.index, pose, alpha)}
  }
}
