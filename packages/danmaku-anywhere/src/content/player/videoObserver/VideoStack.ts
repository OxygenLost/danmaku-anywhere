/**
 * Tracks video elements currently in the DOM and manages play/pause listeners
 * on each. Provides priority-based selection of the "best" active video.
 */
export class VideoStack {
  private videos: HTMLVideoElement[] = []
  private listeners = new WeakMap<HTMLVideoElement, () => void>()

  /**
   * Add a video to the stack. Returns false if already tracked (dedup guard).
   * Attaches play/pause listeners that call onPlayStateChange.
   */
  add(video: HTMLVideoElement, onPlayStateChange: () => void): boolean {
    if (this.videos.includes(video)) {
      return false
    }

    this.videos.push(video)
    video.addEventListener('play', onPlayStateChange)
    video.addEventListener('pause', onPlayStateChange)
    this.listeners.set(video, onPlayStateChange)
    return true
  }

  /**
   * Remove a video from the stack. Returns false if not tracked.
   * Detaches its play/pause listeners.
   */
  remove(video: HTMLVideoElement): boolean {
    const index = this.videos.indexOf(video)
    if (index === -1) {
      return false
    }

    this.videos.splice(index, 1)
    const listener = this.listeners.get(video)
    if (listener) {
      video.removeEventListener('play', listener)
      video.removeEventListener('pause', listener)
      this.listeners.delete(video)
    }
    return true
  }

  /** Returns a snapshot of tracked videos contained within the given element. */
  within(element: Element): HTMLVideoElement[] {
    return this.videos.filter((v) => element.contains(v))
  }

  /**
   * Select the highest-priority video from the stack.
   *
   * Priority order:
   * 1. Playing and visible, largest rendered area wins
   * 2. Playing, largest rendered area wins
   * 3. Visible, largest rendered area wins
   * 4. Largest rendered area
   * 5. First in stack (FIFO)
   */
  selectBest(): HTMLVideoElement | undefined {
    let best:
      | {
          video: HTMLVideoElement
          bucket: number
          area: number
        }
      | undefined

    for (const video of this.videos) {
      const bucket = getPriorityBucket(video)
      const area = getRenderedArea(video)

      if (
        best === undefined ||
        bucket < best.bucket ||
        (bucket === best.bucket && area > best.area)
      ) {
        best = {
          video,
          bucket,
          area,
        }
      }
    }

    return best?.video
  }

  /** Remove all tracked videos and detach their listeners. */
  clear(): void {
    for (const video of this.videos) {
      const listener = this.listeners.get(video)
      if (listener) {
        video.removeEventListener('play', listener)
        video.removeEventListener('pause', listener)
      }
    }
    this.videos = []
  }
}

function getPriorityBucket(video: HTMLVideoElement): number {
  const playing = !video.paused
  const visible = isVisible(video)

  if (playing && visible) {
    return 0
  }
  if (playing) {
    return 1
  }
  if (visible) {
    return 2
  }
  return 3
}

function isVisible(video: HTMLVideoElement): boolean {
  if (typeof video.checkVisibility === 'function') {
    try {
      return video.checkVisibility()
    } catch {
      // Some browsers and video lifecycles are less consistent here.
    }
  }

  return getRenderedArea(video) > 0
}

function getRenderedArea(video: HTMLVideoElement): number {
  const width = video.clientWidth || video.getBoundingClientRect().width || 0
  const height = video.clientHeight || video.getBoundingClientRect().height || 0
  return width * height
}
