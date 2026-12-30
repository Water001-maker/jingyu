// Distances are measured in scene pixels. The clock advances only while visible.
export const goal = 6
const nose = { x: 161, y: 64 }
export type Phase = "ready" | "incoming" | "outgoing" | "miss" | "won"
export class Rally {
  phase: Phase = "ready"
  paused = false
  hits = 0
  time = 0
  from = { x: 46, y: 101 }
  get playing() {
    return this.phase === "incoming" || this.phase === "outgoing"
  }
  get duration() {
    return this.phase === "incoming" ? 1.68 - this.hits * 0.108 : 1.04
  }
  get t() {
    return this.time / this.duration
  }
  get canHit() {
    return this.phase === "incoming" && this.t >= 0.79 && !this.paused
  }
  get position() {
    const t = this.t
    if (this.phase === "miss") return { x: 36, y: 120 }
    if (!this.playing) return nose
    const [from, to] = this.phase === "incoming" ? [nose, { x: 46, y: 101 }] : [this.from, nose]
    // An early volley starts higher up. Keep the whole ball in frame.
    const arc = Math.min(47 + [0, 5, -8, 3, -3, 4][this.hits % goal], Math.min(from.y, to.y) - 12)
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - 4 * arc * t * (1 - t) }
  }
  step(seconds: number) {
    if (!this.playing || this.paused || seconds <= 0) return
    this.time += seconds
    if (this.phase === "outgoing" && this.t >= 1) {
      this.time -= this.duration
      this.phase = this.hits === goal ? "won" : "incoming"
    }
    if (this.phase === "incoming" && this.t >= 1.08) {
      this.phase = "miss"
      this.time = 0
    }
  }
  press() {
    if (this.paused) {
      this.paused = false
      return
    }
    if (!this.playing) {
      this.hits = 0
      this.phase = "incoming"
    } else if (this.canHit) {
      this.from = this.position
      this.hits++
      this.phase = "outgoing"
    } else return
    this.time = 0
  }
}
