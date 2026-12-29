"use client"
import { useState, useRef } from "react"
import { Check, Camera, ChevronDown, RefreshCw, Sparkles, X } from "lucide-react"
import { localLooks } from "./whale-inspiration"
import { decodeLook, encodeLook, paintOptions, type Look, type WhaleDraft } from "./whale-look"
import { whaleSrc, whaleBackground } from "./whale-sprite"

type Props = {
  draft: WhaleDraft
  picture: string
  busy: boolean
  saved: boolean
  restore?: () => void
  apply: (code: string) => void
  model?: { model: string; baseUrl: string; revision: string }
  request: () => Promise<Look[]>
}
function describe(code: string) {
  return decodeLook(code)!.features.map((n, i) => paintOptions[i][n])
}
type Batch = { codes: string[]; source: string; draft: string }

export function AvatarStudio({ draft, picture, busy, saved, restore, apply, model, request }: Props) {
  const [open, setOpen] = useState(false)
  const [batch, setBatch] = useState<Batch>()
  const [index, setIndex] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const toggle = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const ready = draft.name.trim().length >= 2 && !!draft.voice.trim()
  const snapshot = JSON.stringify(draft)
  const stale = batch && snapshot !== batch.draft
  const code = batch?.codes[index]
  const current = decodeLook(picture)
  const action = saved ? "保存名片" : "接它入海"

  function close() {
    setOpen(false)
    toggle.current?.focus({ preventScroll: true })
  }
  function show(codes: string[], source: string) {
    setError("")
    setBatch({ codes, source, draft: snapshot })
    setIndex(0)
    requestAnimationFrame(() => picker.current?.scrollIntoView({ block: "nearest" }))
  }
  function design(remix = false) {
    if (ready) show(localLooks(draft, remix), "本机搭配")
  }
  async function ask() {
    if (!model || pending || busy || !ready) return
    setPending(true)
    setError("")
    try {
      show((await request()).map(encodeLook), model.model)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(false)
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
          disabled={busy}
          onClick={() => {
            if (open) return close()
            setOpen(true)
            setError("")
            if (!batch || stale) design()
          }}
        >
          {open ? <X size={16} /> : <Sparkles size={16} />}
          {open ? "收起预览" : "AI 生成小鲸鱼"}
        </button>
      </div>
      {open ? (
        <div className="whale-studio" ref={picker}>
          {!ready ? (
            <small role="status">先写下昵称（至少 2 个字）和性格。加上鱼设，小鲸鱼会更像你想的那一只。</small>
          ) : (
            <>
              <div className="studio-line">
                <strong>「{draft.name.trim()}」的专属造型</strong>
                <button type="button" disabled={busy} onClick={() => design(!!batch && !stale)}>
                  <RefreshCw size={14} />
                  {!batch || stale ? "按新资料生成" : "本机换一组"}
                </button>
              </div>
              {stale && <small role="status">资料有变化，下面还是上次的预览。</small>}
              {batch && code && (
                <>
                  <div className="studio-choices" aria-label="选择一只小鲸鱼" role="group">
                    {batch.codes.map((key, i) => {
                      const [coat, hat, pattern, eye, tail] = describe(key)
                      return (
                        <button
                          type="button"
                          key={key}
                          disabled={busy}
                          aria-pressed={index === i}
                          onClick={() => setIndex(i)}
                          aria-label={[coat, hat, pattern, eye, tail].join("，")}
                        >
                          <span className="studio-sea" style={{ backgroundColor: whaleBackground(key) }}>
                            <img src={whaleSrc(0, key)} alt="" />
                            {index === i && <Check aria-hidden size={18} />}
                          </span>
                          <b>
                            {coat} · {hat}
                          </b>
                        </button>
                      )
                    })}
                  </div>
                  <div className="studio-line studio-choice">
                    <div aria-live="polite">
                      <b>{describe(code).slice(2, 5).join(" · ")}</b>
                      <small>
                        {batch.source} · 点「{action}」后生效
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
              {model ? (
                <details className="studio-model" key={model.revision}>
                  <summary>
                    <Sparkles size={15} />
                    让我的 AI 模型设计
                    <ChevronDown size={15} />
                  </summary>
                  <small>
                    将当前昵称、性格、鱼设、自我介绍和习惯标签发给 {model.model}（{model.baseUrl || "本地模型"}
                    ）。消耗今日 Token，可能产生费用。
                  </small>
                  <button type="button" disabled={busy} onClick={ask}>
                    {pending ? "正在设计…" : "确认发送并生成三款"}
                  </button>
                </details>
              ) : (
                <small>
                  本机根据昵称、性格、鱼设等搭配，不消耗 Token。
                  {saved ? "配置 API 后，也能用自己的模型设计。" : "入海并配置 API 后，还能用自己的模型设计。"}
                </small>
              )}
              {pending && <small role="status">模型正在设计小鲸鱼，原头像会保留。</small>}
              {error && <small role="alert">{error}</small>}
            </>
          )}
        </div>
      ) : (
        (current || restore) && (
          <div className="studio-line studio-current">
            {current ? (
              <>
                <img width="43" height="35" src={whaleSrc(0, picture)} alt="" />
                <span>
                  {describe(picture).slice(0, 3).join(" · ")}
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
    </>
  )
}
