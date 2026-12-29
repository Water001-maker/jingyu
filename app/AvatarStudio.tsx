"use client"
import { useRef, useState } from "react"
import { Camera, Check, ChevronDown, Dices, LoaderCircle, Sparkles, X } from "lucide-react"
import { blueSpout } from "./blue-spout"
import { decodeArt, decodeLook, type WhaleDraft } from "./whale-look"
import { whaleSrc, whaleBackground } from "./whale-sprite"

type Mode = "random" | "profile"
type Props = {
  draft: WhaleDraft
  picture: string
  available: boolean
  busy: boolean
  saved: boolean
  restore?: () => void
  apply: (code: string) => void
  model?: { model: string; baseUrl: string; revision: string }
  request: (mode: Mode) => Promise<string[]>
}
type Batch = { pictures: string[]; draft?: string }

function WhalePreview({ picture, selected }: { picture: string; selected?: boolean }) {
  return (
    <span className="studio-sea" style={{ backgroundColor: whaleBackground(picture) }}>
      <img src={whaleSrc(0, picture)} alt="" />
      {selected && <Check aria-hidden size={18} />}
    </span>
  )
}

export function AvatarStudio({ draft, picture, available, busy, saved, restore, apply, model, request }: Props) {
  const [open, setOpen] = useState(false)
  const [batch, setBatch] = useState<Batch>()
  const [index, setIndex] = useState(0)
  const [pending, setPending] = useState<Mode>()
  const [error, setError] = useState("")
  const toggle = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const ready = draft.name.trim().length >= 2 && !!draft.voice.trim()
  const snapshot = JSON.stringify(draft)
  const stale = batch?.draft && snapshot !== batch.draft
  const code = batch?.pictures[index]
  const spoutSelected = picture === blueSpout
  const art = decodeArt(picture)
  const current = art || decodeLook(picture)
  const action = saved ? "保存名片" : "接它入海"

  function close() {
    setOpen(false)
    toggle.current?.focus({ preventScroll: true })
  }
  async function draw(mode: Mode) {
    if (pending || busy || !available || (mode === "profile" && (!model || !ready))) return
    setPending(mode)
    setError("")
    try {
      const pictures = await request(mode)
      if (pictures?.length !== 3 || !pictures.every(p => decodeArt(p))) throw Error("没有收到完整的像素画，请重试。")
      setBatch({ pictures, draft: mode === "profile" ? snapshot : undefined })
      setIndex(0)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(undefined)
      requestAnimationFrame(() => picker.current?.scrollIntoView({ block: "nearest" }))
    }
  }
  return (
    <>
      <div className="setting-title">
        <h3><Camera size={18} />公开头像</h3>
        {available && (
          <button type="button" ref={toggle} className="studio-toggle" aria-expanded={open} disabled={busy}
            onClick={() => {
              if (open) return close()
              setOpen(true)
              if (!batch) void draw("random")
              requestAnimationFrame(() => picker.current?.scrollIntoView({ block: "nearest" }))
            }}>
            {open ? <X size={16} /> : <Sparkles size={16} />}
            {open ? "收起预览" : batch ? "查看 AI 头像" : "AI 随机画鲸鱼"}
          </button>
        )}
      </div>
      {open ? (
        <div className="whale-studio" ref={picker}>
          <div className="studio-line studio-actions">
            <strong>{batch?.draft ? "鱼设灵感" : "随机灵感"}</strong>
            <button type="button" disabled={busy || !!pending} onClick={() => draw("random")}>
              <Dices size={16} />{batch ? "再画一组" : "随机画三只"}
            </button>
          </div>
          {pending && (
            <div className="studio-progress" role="status">
              <LoaderCircle size={18} />
              {pending === "profile" ? "正在根据鱼设画三只鲸鱼…" : "AI 正在画三只新鲸鱼…"}
            </div>
          )}
          {stale && <small role="status">名片有变化，下面是上一次的预览。</small>}
          {batch && code && (
            <>
              <div className="studio-choices" aria-label="选择一只小鲸鱼" role="group">
                {batch.pictures.map((key, i) => (
                  <button type="button" key={key} disabled={busy} aria-pressed={index === i}
                    onClick={() => setIndex(i)} aria-label={`第 ${i + 1} 只鲸鱼`}>
                    <WhalePreview picture={key} selected={index === i} />
                  </button>
                ))}
              </div>
              <div className="studio-line studio-choice">
                <div aria-live="polite">
                  <b>已选第 {index + 1} 只</b>
                  <small>点「{action}」后生效</small>
                </div>
                <button type="button" className="primary" disabled={busy} onClick={() => { apply(code); close() }}>
                  <Check size={16} />用这只
                </button>
              </div>
            </>
          )}
          {error && <small role="alert">{error}</small>}
          {model && ready && (
            <details className="studio-model" key={model.revision}>
              <summary><Sparkles size={15} />按鱼设画一组<ChevronDown size={15} /></summary>
              <small>
                将昵称、性格、鱼设、介绍和标签发给 {model.model}（{model.baseUrl || "本地模型"}）提炼绘画灵感，
                用作配色参考。会消耗今日 Token，你的模型服务商可能收费。
              </small>
              <button type="button" disabled={busy} onClick={() => draw("profile")}>确认发送并绘制</button>
            </details>
          )}
        </div>
      ) : !spoutSelected && (current || restore) && (
        <div className="studio-line studio-current">
          {current ? (
            <>
              <img width="43" height="35" src={whaleSrc(0, picture)} alt="" />
              <span>{art ? "AI 像素鲸鱼" : "像素鲸鱼"}{restore ? "（待保存）" : ""}</span>
            </>
          ) : <span>头像已更换，点「{action}」后生效</span>}
          {restore && <button type="button" disabled={busy} onClick={restore}>还原头像</button>}
        </div>
      )}
      <div className="studio-line studio-spout">
        <button type="button" className="spout-pick" disabled={busy} aria-label="喷水小蓝鲸" aria-pressed={spoutSelected}
          onClick={() => { apply(blueSpout); setOpen(false) }}>
          <WhalePreview picture={blueSpout} />
          <span className="spout-name">
            <b>喷水小蓝鲸</b>
            <small>{spoutSelected ? (restore ? `点「${action}」后生效` : "当前头像") : "海湾经典款"}</small>
          </span>
          {spoutSelected ? <Check size={19} aria-hidden /> : <span>用这只</span>}
        </button>
        {spoutSelected && restore && <button type="button" disabled={busy} onClick={restore}>还原头像</button>}
      </div>
    </>
  )
}
