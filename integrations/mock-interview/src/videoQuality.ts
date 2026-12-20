export type VideoQuality = 'auto' | '1080' | '720'
export type Resolution = 1080 | 720

export function preferredHeight(quality:VideoQuality, connection?: {saveData?:boolean; effectiveType?:string}):Resolution {
  if (quality !== 'auto') return quality === '1080' ? 1080 : 720
  if (connection?.saveData || ['slow-2g','2g','3g'].includes(connection?.effectiveType ?? '')) return 720
  return 1080
}

/** Separate isolated slow frames from a sustained decoder or network bottleneck. */
export class PlaybackHealth {
  private start?: {time:number; total:number; lost:number}
  private slowWindows = 0

  sample(time:number, total:number, lost:number) {
    const previous = this.start
    if (!previous || time-previous.time > 5500 || total < previous.total || lost < previous.lost) {
      this.start = {time,total,lost}
      this.slowWindows = 0
      return false
    }
    const elapsed = time-previous.time
    if (elapsed < 2500) return false
    this.start = {time,total,lost}
    const frames = total-previous.total
    const poor = frames < elapsed*.020 || lost-previous.lost > frames*.06
    this.slowWindows = poor ? this.slowWindows+1 : 0
    return this.slowWindows >= 2
  }
}
