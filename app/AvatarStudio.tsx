"use client"
import { useRef, useState } from "react"
import { Camera, Check, ChevronDown, RefreshCw, Undo2, LoaderCircle, Sparkles, X } from "lucide-react"
import { blueSpout } from "./blue-spout"
import type { Print } from "./whale-painter"
import { decodeArt, decodeLook, paintOptions, type Sketch, type WhaleDraft } from "./whale-look"
import { whaleSrc, whaleBackground } from "./whale-sprite"

type Mode = "random" | "profile" | "sketch" | "local"
type Props = {
  draft: WhaleDraft
  picture: string
  available: boolean
  busy: boolean
  saved: boolean
  restore?: () => void
  apply: (code: string) => void
  model?: { model: string; baseUrl: string; revision: string }
  request: (mode: Exclude<Mode, "local">) => Promise<{ pictures?: string[]; sketches?: Sketch[] }>
}
type Batch = {
  pictures: string[]
  draft?: string
  index: number
  revision?: string
  mode: Mode
  labels?: string[][]
}
type Sheet = { current?: Batch; previous?: Batch }

function describe(picture: string) {
  return decodeLook(picture)?.features.map((v, i) => paintOptions[i][v])
}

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
  const [style, setStyle] = useState<"classic" | "spout">("classic")
  const [sets, setSets] = useState<{ classic?: Sheet; spout?: Sheet }>({})
  const recent = useRef<Print[]>([])
  const requesting = useRef(false)
  const classic = style === "classic"
  const sheet = sets[style]
  const batch = sheet?.current
  const index = batch?.index ?? 0
  const [pending, setPending] = useState<Mode>()
  const [error, setError] = useState("")
  const toggle = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const ready = draft.name.trim().length >= 2 && !!draft.voice.trim()
  const snapshot = JSON.stringify(draft)
  const stale = batch?.draft && snapshot !== batch.draft
  const code = batch?.pictures[index]
  const details = batch?.labels?.[index]
  const paid = batch?.mode === "profile" || batch?.mode === "sketch"
  const reconfirm = paid && (stale || !model || batch.revision !== model.revision)
  const fallback = classic ? "local" : "random"
  const confirm = useRef<HTMLDetailsElement>(null)
  const locked = busy || !!pending
  const spoutSelected = picture === blueSpout
  const art = decodeArt(picture)
  const current = art || decodeLook(picture)
  const action = saved ? "保存名片" : "接它入海"

  function close() {
    setOpen(false)
    toggle.current?.focus({ preventScroll: true })
  }
  function reveal() {
    requestAnimationFrame(() => requestAnimationFrame(() => picker.current?.scrollIntoView({ block: "nearest" })))
  }
  function switchStyle(next: "classic" | "spout") {
    setStyle(next)
    setError("")
    if (!sets[next]) void draw(next === "classic" ? "local" : "random")
  }
  async function draw(mode: Mode) {
    const external = mode === "sketch" || mode === "profile"
    if (locked || requesting.current || (external && (!model || !ready))) return
    requesting.current = true
    setPending(mode)
    setError("")
    try {
      const next = mode === "sketch" || mode === "local" ? "classic" : "spout"
      let pictures: string[], labels: string[][] | undefined
      if (next === "classic") {
        const { paintBatch } = await import("./whale-painter")
        const sketches = mode === "sketch" ? (await request("sketch")).sketches : undefined
        if (mode === "sketch" && sketches?.length !== 3) throw Error("模型没有返回完整的三款造型，已保留原预览。")
        const paintings = paintBatch(draft, recent.current, sketches)
        pictures = paintings.map((p) => p.picture)
        labels = paintings.map((p) => p.labels)
        recent.current = [...recent.current, ...paintings.map((p) => p.print)].slice(-18)
      } else {
        const result = await request(mode === "profile" ? "profile" : "random")
        if (
          !Array.isArray(result.pictures) ||
          result.pictures.length !== 3 ||
          new Set(result.pictures).size !== 3 ||
          !result.pictures.every(
            (p) =>
              decodeArt(p) &&
              !sets.spout?.current?.pictures.includes(p) &&
              !sets.spout?.previous?.pictures.includes(p),
          )
        )
          throw Error("没有收到三只新鲸鱼，已保留原预览。")
        pictures = result.pictures
      }
      const current = {
        pictures,
        labels,
        draft: mode === "random" ? undefined : snapshot,
        index: 0,
        mode,
        revision: external ? model?.revision : undefined,
      }
      setSets((prev) => ({ ...prev, [next]: { previous: prev[next]?.current, current } }))
      if (confirm.current) confirm.current.open = false
    } catch (e) {
      setError((e as Error).message)
    } finally {
      requesting.current = false
      setPending(undefined)
      reveal()
    }
  }
  function redraw() {
    if (reconfirm) {
      if (confirm.current) {
        confirm.current.open = true
        confirm.current.scrollIntoView({ block: "nearest" })
      }
      return
    }
    void draw(batch?.mode ?? fallback)
  }
  return (
    <>
      <div className="setting-title">
        <h3>
          <Camera size={18} />
          公开头像
        </h3>
        <button
          type="button"
          ref={toggle}
          className="studio-toggle"
          aria-expanded={open}
          disabled={locked}
          onClick={() => {
            if (open) return close()
            setOpen(true)
            if (classic && !batch) void draw("local")
            else reveal()
          }}
        >
          {open ? <X size={16} /> : <Sparkles size={16} />}
          {open ? "收起预览" : "AI 生成小鲸鱼"}
        </button>
      </div>
      {open ? (
        <div className="whale-studio" ref={picker}>
          <div className="studio-line studio-actions">
            {available ? (
              <div className="studio-styles" role="group" aria-label="鲸鱼风格">
                <button
                  type="button"
                  disabled={locked}
                  aria-pressed={classic}
                  onClick={() => switchStyle("classic")}
                >
                  专属造型
                </button>
                <button
                  type="button"
                  disabled={locked}
                  aria-pressed={!classic}
                  onClick={() => switchStyle("spout")}
                >
                  喷水鲸
                </button>
              </div>
            ) : (
              <strong>专属造型</strong>
            )}
            <button
              type="button"
              className="studio-remix"
              disabled={locked || (!!paid && (!ready || !model))}
              onClick={redraw}
            >
              <RefreshCw size={15} />
              {reconfirm ? "重新确认" : paid ? "再画 · 用 Token" : stale ? "按新资料画" : "再画一组"}
            </button>
          </div>
          {pending && (
            <div className="studio-progress" role="status">
              <LoaderCircle size={18} />
              {pending !== "random" ? "正在根据鱼设设计三款造型…" : "AI 正在画三只新鲸鱼…"}
            </div>
          )}
          {stale && <small role="status">名片有变化，下面是上一次的预览。</small>}
          {batch && code && (
            <>
              <div className="studio-choices" aria-label="选择一只小鲸鱼" role="group">
                {batch.pictures.map((key, i) => {
                  const labels = batch.labels?.[i]
                  return (
                    <button
                      type="button"
                      key={key}
                      disabled={locked}
                      aria-pressed={index === i}
                      className={labels ? "studio-character" : undefined}
                      onClick={() =>
                        setSets((prev) => ({ ...prev, [style]: { ...sheet, current: { ...batch, index: i } } }))
                      }
                      aria-label={labels ? labels.join("，") : `第 ${i + 1} 只喷水鲸`}
                    >
                      <WhalePreview picture={key} selected={index === i} />
                      {labels && (
                        <b>
                          {labels[0]} · {labels[1]}
                        </b>
                      )}
                    </button>
                  )
                })}
              </div>
              <div className="studio-line studio-choice">
                <div aria-live="polite">
                  <b>{details ? details.slice(2, 5).join(" · ") : `已选第 ${index + 1} 只喷水鲸`}</b>
                  <small>
                    {paid ? "我的 AI · " : classic ? "本机绘制 · " : ""}点「{action}」后生效
                  </small>
                </div>
                <button
                  type="button"
                  className="primary"
                  disabled={locked}
                  onClick={() => {
                    apply(code)
                    close()
                  }}
                >
                  <Check size={16} />
                  用这只
                </button>
              </div>
            </>
          )}
          {error && <small role="alert">{error}</small>}
          {(paid || sheet?.previous) && (
            <div className="studio-line studio-history">
              {sheet?.previous && (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setSets((prev) => ({ ...prev, [style]: { current: sheet.previous, previous: sheet.current } }))
                    setError("")
                  }}
                >
                  <Undo2 size={15} />
                  换回上组
                </button>
              )}
              {paid && (
                <button type="button" disabled={locked} onClick={() => draw(fallback)}>
                  {classic ? "改用本机绘制" : "改画随机喷水鲸"}
                </button>
              )}
            </div>
          )}
          {classic && !paid && (
            <small>
              {ready ? "本机模型按名片重新绘制，不消耗 Token。" : "填好昵称和性格后，可按新资料重画。"}
            </small>
          )}
          {paid && (
            <small role="status">
              {reconfirm
                ? "资料或模型已变化，请重新确认后再画。"
                : "再画会再次发送当前名片给 " + model?.model + "，消耗 Token，服务商可能收费。"}
            </small>
          )}
          {model && ready && (!paid || reconfirm) && (
            <details ref={confirm} className="studio-model" key={style + model.revision + snapshot}>
              <summary>
                <Sparkles size={15} />
                {classic ? "用我的 AI 画专属图案" : "按鱼设画一组"}
                <ChevronDown size={15} />
              </summary>
              <small>
                将昵称、性格、鱼设、介绍和标签发给 {model.model}（{model.baseUrl || "本地模型"}），
                {classic ? "让它创作配色、头饰和背纹像素，再由本机模型绘制鲸鱼。" : "提炼喷水鲸的配色灵感。"}
                每次生成会消耗今日 Token，模型服务商可能收费。
              </small>
              <button type="button" disabled={locked} onClick={() => draw(classic ? "sketch" : "profile")}>
                确认发送并生成
              </button>
            </details>
          )}
        </div>
      ) : (
        !spoutSelected &&
        (current || restore) && (
          <div className="studio-line studio-current">
            {current ? (
              <>
                <img width="43" height="35" src={whaleSrc(0, picture)} alt="" />
                <span>
                  {art ? "AI 像素鲸鱼" : describe(picture)?.slice(0, 3).join(" · ")}
                  {restore ? "（待保存）" : ""}
                </span>
              </>
            ) : (
              <span>头像已更换，点「{action}」后生效</span>
            )}
            {restore && (
              <button type="button" disabled={locked} onClick={restore}>
                还原头像
              </button>
            )}
          </div>
        )
      )}
      <div className="studio-line studio-spout">
        <button
          type="button"
          className="spout-pick"
          disabled={locked}
          aria-label="喷水小蓝鲸"
          aria-pressed={spoutSelected}
          onClick={() => {
            apply(blueSpout)
            setOpen(false)
          }}
        >
          <WhalePreview picture={blueSpout} />
          <span className="spout-name">
            <b>喷水小蓝鲸</b>
            <small>{spoutSelected ? (restore ? `点「${action}」后生效` : "当前头像") : "海湾经典款"}</small>
          </span>
          {spoutSelected ? <Check size={19} aria-hidden /> : <span>用这只</span>}
        </button>
        {spoutSelected && restore && (
          <button type="button" disabled={locked} onClick={restore}>
            还原头像
          </button>
        )}
      </div>
    </>
  )
}
