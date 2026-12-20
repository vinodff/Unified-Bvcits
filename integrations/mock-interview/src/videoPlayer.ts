import { mediaUrl } from './hosting'
import { PlaybackHealth, preferredHeight, type Resolution, type VideoQuality } from './videoQuality'

type Frame = (video: HTMLVideoElement, now:number, mediaTime:number) => void

/** One native decoder in steady state. A replacement is only shown after it
 * has decoded the matching shot, so resolution changes never expose a blank tile. */
export function videoPlayer(primary:HTMLVideoElement, spare:HTMLVideoElement, draw:Frame,
  onResolution:(height:Resolution)=>void, onError:()=>void) {
  let current = primary
  let pending: HTMLVideoElement | undefined
  let pendingHeight: Resolution | undefined
  let height: Resolution | undefined
  let quality: VideoQuality = 'auto'
  let health = new PlaybackHealth()
  let frame = 0
  let lastDraw = -Infinity
  let lastVideo = -Infinity
  let lastTime = 0
  let previewFrames = 0
  let previewReady = false
  let previewTime = -1
  let watchdog = 0
  let startup = 0
  let disposed = false
  let generation = 0
  let started = false
  let corrections = 0
  let joinPaint = 0
  let joinTimeout = 0
  let readyForVoice: (() => void) | undefined
  let stageFrame = 0
  const callbacks = new Map<HTMLVideoElement,number>()
  const interval = 1000/30
  const connection = (navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection

  function release(video: HTMLVideoElement) {
    const callback = callbacks.get(video)
    if (callback !== undefined) video.cancelVideoFrameCallback(callback)
    callbacks.delete(video)
    video.onerror = video.onloadedmetadata = video.onplaying = null
    video.pause()
    video.removeAttribute('src')
    video.load()
  }

  function present(video:HTMLVideoElement, now:number, time:number) {
    if (disposed || video.readyState < 2 || !video.videoWidth || video.seeking) return
    if (pending === video) {
      if (!started || video.paused) return
      if (video !== current && !current.error && Number.isFinite(video.duration) && video.duration > 0) {
        const skew = Math.abs(current.currentTime-video.currentTime)
        if (Math.min(skew,video.duration-skew) > .085 && corrections < 2) {
          corrections++
          video.currentTime = current.currentTime % video.duration
          return
        }
      }
      const old = current
      current = video
      height = pendingHeight!
      pending = pendingHeight = undefined
      window.clearTimeout(startup)
      current.className = 'footage'
      current.removeAttribute('aria-hidden')
      current.setAttribute('aria-label','AI interviewer')
      current.dataset.resolution = String(height)
      health = new PlaybackHealth()
      if (current !== old) {
        old.className = 'footage-standby'
        old.setAttribute('aria-hidden','true')
        old.removeAttribute('aria-label')
        delete old.dataset.resolution
        release(old)
      }
      if (previewReady) onResolution(height)
    }
    if (video !== current || document.hidden) return
    // The playing event can precede the first smooth run of decoded frames.
    // Let the lobby absorb initial decoder and texture setup before enabling Join.
    if (!previewReady && height && time > 0 && time !== previewTime) {
      previewTime = time
      previewFrames = now-lastDraw <= 2*interval ? previewFrames+1 : 1
      if (previewFrames >= 4) {
        previewReady = true
        onResolution(height)
      }
    }
    lastDraw = now
    draw(video,now,time)
  }

  function load(target: Resolution) {
    if (disposed || pendingHeight === target) return
    if (pending) {
      generation++
      window.clearTimeout(startup)
      release(pending)
      pending = pendingHeight = undefined
    }
    if (height === target && !current.error) return
    const next = !height ? current : current === primary ? spare : primary
    const id = ++generation
    started = false
    corrections = 0
    pending = next
    pendingHeight = target
    next.muted = true
    next.onloadedmetadata = () => {
      if (id === generation && next !== current && Number.isFinite(next.duration) && next.duration > 0) {
        next.currentTime = current.currentTime % next.duration
      }
    }
    function failed() {
      if (disposed || (next !== pending && next !== current)) return
      if (next === pending && id !== generation) return
      if (target === 1080 && (!height || current.error)) return load(720)
      if (next === pending) {
        generation++
        release(next)
        pending = pendingHeight = undefined
      }
      if (!height || current.error) onError()
    }
    next.onerror = failed
    const url = mediaUrl('interviewer-' + target + '.mp4')
    if (next.getAttribute('src') !== url || next.error) next.src = url
    if (typeof next.requestVideoFrameCallback === 'function') {
      const presented: VideoFrameRequestCallback = (now,metadata) => {
        if (disposed || (next !== current && next !== pending) || (next === pending && id !== generation)) return
        callbacks.set(next,next.requestVideoFrameCallback(presented))
        if (next.seeking || next.readyState < 2) return
        present(next,now,metadata.mediaTime)
        if (next === current && height) {
          lastVideo = now
          lastTime = metadata.mediaTime
          if (readyForVoice && !joinPaint && !next.paused) {
            if (stageFrame && now-stageFrame <= interval*2 && performance.now()-now <= interval*2) readyForVoice()
            stageFrame = now
          }
        }
      }
      callbacks.set(next,next.requestVideoFrameCallback(presented))
    }
    // A browser may throttle callbacks while the second video is transparent.
    next.onplaying = () => {
      if (next !== pending || id !== generation || disposed) return
      started = true
      present(next,performance.now(),next.currentTime)
    }
    if (target === 1080 && !height && quality === 'auto') {
      // Leave room for the 720p decoder to start before the 4.5s voice-only
      // escape in the lobby, including up to 1.1s for the face atlas.
      startup = window.setTimeout(() => {
        if (id === generation && next === pending && quality === 'auto' && !document.hidden) load(720)
      },1900)
    }
    void next.play().catch(() => {
      if (id === generation && next === pending) failed()
    })
  }

  function fallback(now:number) {
    frame = requestAnimationFrame(fallback)
    if (document.hidden || now-lastDraw < interval-1) return
    if (pending && started) present(pending,now,pending.currentTime)
    if (!height || now-lastVideo < 2*interval) return
    const advanced = Math.abs(current.currentTime-lastTime) > 2/30
    present(current,now,advanced || !Number.isFinite(lastVideo) ? current.currentTime : lastTime)
  }
  frame = requestAnimationFrame(fallback)
  watchdog = window.setInterval(() => {
    if (document.hidden || quality !== 'auto' || height !== 1080 || pending || current.paused) {
      health = new PlaybackHealth()
      return
    }
    const sample = current.getVideoPlaybackQuality?.()
    if (sample && health.sample(performance.now(),sample.totalVideoFrames,sample.droppedVideoFrames)) load(720)
  }, 1000)

  return {
    enterMeeting() {
      if (!height || pending || document.hidden) return
      // Keep the last decoded preview frame on screen across the resize. Otherwise
      // the decoder can skip several frames while the larger surface is allocated.
      const video = current
      const wasPaused = video.paused
      if (!wasPaused) video.pause()
      return new Promise<void>(resolve => {
        stageFrame = 0
        function resume() {
          cancelAnimationFrame(joinPaint)
          joinPaint = 0
          if (disposed || current !== video || !video.paused) return
          void video.play().then(() => {
            if (typeof video.requestVideoFrameCallback !== 'function') readyForVoice?.()
          }).catch(() => {
            if (!disposed && current === video) onError()
            readyForVoice?.()
          })
        }
        readyForVoice = () => {
          window.clearTimeout(joinTimeout)
          if (joinPaint) resume()
          readyForVoice = undefined
          resolve()
        }
        // A hidden tab or stalled decoder must not block an audio-only interview.
        joinTimeout = window.setTimeout(readyForVoice, 450)
        // A phone can suspend an offscreen preview. Use the Join gesture to
        // restart that video immediately instead of waiting for another paint.
        if (wasPaused) {
          resume()
          return
        }
        let lastPaint = 0
        let stable = 0
        const start = performance.now()
        function settle(now:number) {
          // Some devices queue stale animation callbacks during GPU allocation.
          // Give the stage a paint, then wait for a short run of on-time frames.
          stable = lastPaint && now-lastPaint <= interval+2 && performance.now()-now <= interval+2 ? stable+1 : 0
          lastPaint = now
          if (stable >= 3 || now-start >= 250) resume()
          else joinPaint = requestAnimationFrame(settle)
        }
        joinPaint = requestAnimationFrame(settle)
      })
    },
    preload(mode:VideoQuality) {
      primary.preload = 'auto'
      primary.src = mediaUrl('interviewer-' + preferredHeight(mode,connection) + '.mp4')
    },
    select(mode:VideoQuality) {
      quality = mode
      load(preferredHeight(mode,connection))
    },
    dispose() {
      disposed = true
      readyForVoice?.()
      window.clearInterval(watchdog)
      window.clearTimeout(startup)
      cancelAnimationFrame(frame)
      release(primary)
      release(spare)
    },
  }
}
