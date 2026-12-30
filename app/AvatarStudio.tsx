"use client"
import { useRef, useState } from "react"
import { Camera, Check, ChevronDown, Dices, LoaderCircle, Sparkles, X } from "lucide-react"
import { blueSpout } from "./blue-spout"
import { localLooks } from "./whale-inspiration"
import { decodeArt, decodeLook, paintOptions, type WhaleDraft } from "./whale-look"
import { whaleSrc, whaleBackground } from "./whale-sprite"

type Mode = "random" | "profile" | "design"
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
type Batch = { pictures: string[]; draft?: string; index: number; fromModel?: boolean }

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
  const [sets, setSets] = useState<{ classic?: Batch; spout?: Batch }>({})
  const classic = style === "classic"
  const batch = sets[style]
  const index = batch?.index ?? 0
  const [pending, setPending] = useState<Mode>()
  const [error, setError] = useState("")
  const toggle = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const ready = draft.name.trim().length >= 2 && !!draft.voice.trim()
  const snapshot = JSON.stringify(draft)
  const stale = batch?.draft && snapshot !== batch.draft
  const code = batch?.pictures[index]
  const details = code && describe(code)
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
    requestAnimationFrame(() => picker.current?.scrollIntoView({ block: "nearest" }))
  }
  function match(remix = false) {
    setError("")
    setSets((prev) => ({ ...prev, classic: { pictures: localLooks(draft, remix), draft: snapshot, index: 0 } }))
    reveal()
  }
  function switchStyle(next: "classic" | "spout") {
    setStyle(next)
    setError("")
    if (next === "classic" && !sets.classic) match()
    if (next === "spout" && !sets.spout) void draw("random")
  }
  async function draw(mode: Mode) {
    if (locked || (mode !== "design" && !available) || (mode !== "random" && (!model || !ready))) return
    setPending(mode)
    setError("")
    try {
      const pictures = await request(mode)
      if (
        !Array.isArray(pictures) ||
        pictures.length !== 3 ||
        new Set(pictures).size !== 3 ||
        !pictures.every((p) => (mode === "design" ? decodeLook(p) : decodeArt(p)))
      ) {
        throw Error("没有收到完整的三款造型，请重试。")
      }
      const next = mode === "design" ? "classic" : "spout"
      setSets((prev) => ({
        ...prev,
        [next]: {
          pictures,
          draft: mode === "random" ? undefined : snapshot,
          index: 0,
          fromModel: mode !== "random",
        },
      }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(undefined)
      reveal()
    }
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
            if (classic && (!batch || (stale && !batch.fromModel))) match()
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
              disabled={locked}
              onClick={() => (classic ? match(!stale) : draw("random"))}
            >
              <Dices size={16} />
              {classic && stale ? "按新资料搭配" : classic ? "换一组" : "再画一组"}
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
                  const labels = describe(key)
                  return (
                    <button
                      type="button"
                      key={key}
                      disabled={locked}
                      aria-pressed={index === i}
                      className={labels ? "studio-character" : undefined}
                      onClick={() => setSets((prev) => ({ ...prev, [style]: { ...batch, index: i } }))}
                      aria-label={labels ? labels.slice(0, 5).join("，") : `第 ${i + 1} 只喷水鲸`}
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
                    {batch.fromModel ? "模型设计 · " : classic ? "本机搭配 · " : ""}点「{action}」后生效
                  </small>
                </div>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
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
          {classic && !batch?.fromModel && (
            <small>
              {ready ? "根据昵称、性格、鱼设和习惯搭配，不消耗 Token。" : "填好昵称和性格后，可以按名片重新搭配。"}
            </small>
          )}
          {model && ready && (
            <details className="studio-model" key={style + model.revision}>
              <summary>
                <Sparkles size={15} />
                {classic ? "让我的 AI 设计造型" : "按鱼设画一组"}
                <ChevronDown size={15} />
              </summary>
              <small>
                将昵称、性格、鱼设、介绍和标签发给 {model.model}（{model.baseUrl || "本地模型"}），
                {classic ? "设计配色、头饰、纹样、表情和尾巴。" : "提炼喷水鲸的配色灵感。"}会消耗今日
                Token，模型服务商可能收费。
              </small>
              <button type="button" disabled={busy} onClick={() => draw(classic ? "design" : "profile")}>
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
              <button type="button" disabled={busy} onClick={restore}>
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
          disabled={busy}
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
          <button type="button" disabled={busy} onClick={restore}>
            还原头像
          </button>
        )}
      </div>
    </>
  )
}
