"use client"
import { useEffect, useRef, useState } from "react"
import { goal, Rally } from "./rally"
import { drawRally } from "./rally-scene"
import "./rally.css"

function status(game: Rally) {
  const { phase, hits, paused, canHit } = game
  const label = paused ? "继续" : phase === "ready" ? "发球" : !game.playing ? "再玩一次" : "回球"
  const message = paused
    ? "休息一会儿，球就在这儿等你。"
    : phase === "ready"
      ? "左边的救生圈变绿时，点一下回球。"
      : phase === "won"
        ? "我们接满六球啦！再来一局？"
        : phase === "miss"
          ? hits
            ? "接住了 " + hits + " 球！下次再快一点。"
            : "扑通！圈一变绿就点，试试看。"
          : phase === "outgoing"
            ? hits === goal
              ? "最后一球，接好啦！"
              : "好球！等我顶回来。"
            : canHit
              ? "就是现在，回球！"
              : "看着左边的圈，等它变绿…"
  return { phase, hits, paused, canHit, label, message }
}

export function RallyGame({ name, src, still = false }: { name: string; src: string; still?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [game] = useState(() => new Rally())
  const [ui, show] = useState(() => status(game))
  const hit = useRef<HTMLButtonElement>(null)
  const pause = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const element = canvas.current!,
      c = element.getContext("2d")!
    const sprite = new Image()
    sprite.src = src
    let last = performance.now(),
      frame = 0,
      seconds = 0,
      previous = status(game)
    const reduced = still || matchMedia("(prefers-reduced-motion: reduce)").matches
    function render() {
      const now = performance.now()
      const delta = Math.min(0.1, (now - last) / 1000)
      last = now
      game.step(delta)
      if (!game.paused && !reduced) seconds += delta
      const next = status(game)
      if (previous.phase !== next.phase || previous.canHit !== next.canHit || previous.paused !== next.paused) {
        previous = next
        show(next)
      }
      drawRally(c, game, sprite, seconds)
    }
    function tick() {
      render()
      frame = game.playing && !game.paused ? requestAnimationFrame(tick) : 0
    }
    function update(action: () => void) {
      cancelAnimationFrame(frame)
      // Repeated input must not reset the simulation clock between frames.
      if (!game.playing || game.paused) last = performance.now()
      action()
      tick()
    }
    function play() {
      update(() => game.press())
    }
    function toggle() {
      if (game.playing)
        update(() => {
          game.paused = !game.paused
        })
    }
    function freeze() {
      if (game.playing && !game.paused) toggle()
    }
    function keyboard(e: KeyboardEvent) {
      if (e.code !== "Space" || e.ctrlKey || e.altKey || e.metaKey || e.target === pause.current) return
      e.preventDefault()
      if (!e.repeat) play()
    }
    const primary = hit.current!,
      control = pause.current!
    primary.addEventListener("click", play)
    control.addEventListener("click", toggle)
    element.addEventListener("click", play)
    window.addEventListener("keydown", keyboard)
    window.addEventListener("blur", freeze)
    document.addEventListener("visibilitychange", freeze)
    sprite.onload = render
    tick()
    return () => {
      cancelAnimationFrame(frame)
      sprite.onload = null
      primary.removeEventListener("click", play)
      control.removeEventListener("click", toggle)
      element.removeEventListener("click", play)
      window.removeEventListener("keydown", keyboard)
      window.removeEventListener("blur", freeze)
      document.removeEventListener("visibilitychange", freeze)
    }
  }, [src, game, still])
  return (
    <div className="rally" data-phase={ui.phase}>
      <div className="rally-top">
        <strong>{name}和我</strong>
        <div className="rally-score" aria-label={"已接住 " + ui.hits + " 球"}>
          {Array.from({ length: goal }, (_, i) => (
            <i key={i} data-lit={i < ui.hits} />
          ))}
          <b>
            {ui.hits} / {goal}
          </b>
        </div>
        <button type="button" ref={pause} disabled={ui.phase !== "incoming" && ui.phase !== "outgoing"}>
          {ui.paused ? "继续" : "暂停"}
        </button>
      </div>
      <div className="rally-field">
        <canvas ref={canvas} width={240} height={140} aria-label="在左侧救生圈变绿时点画面或按回球键" />
        {ui.paused && <span>已暂停</span>}
      </div>
      <div className="rally-info" aria-live="polite">
        {ui.message}
      </div>
      <button type="button" className="rally-action" ref={hit} data-ready={ui.canHit}>
        {ui.label}
      </button>
      <div className="rally-hint">点画面或按空格 · 合作接满 {goal} 球</div>
    </div>
  )
}
