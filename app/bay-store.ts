import { env } from "cloudflare:workers"
import { advance, arrive, changeBay, type BayState, type BayUpdate, type Contact } from "./bay-life"
import { one, rows, sql, Problem } from "./engine"

// The owner comes from the authenticated request. Never accept a trip, timestamp or visitor from the client.
export async function accessBay(owner: string, whale: string, op?: BayUpdate) {
  if (!whale || typeof whale !== "string" || whale.length > 96) throw new Problem("请先选择自己的鲸鱼。")
  const local = env.bayStore
  const owned = () => one("SELECT created FROM whales WHERE id=? AND owner=?", whale, owner)
  for (let attempt = 0; attempt < 4; attempt++) {
    const record = local
      ? await owned()
      : await one(
          `SELECT w.created,b.revision,b.payload FROM whales w LEFT JOIN bay_state b ON b.whale=w.id
       WHERE w.id=? AND w.owner=?`,
          whale,
          owner,
        )
    if (!record) throw new Problem("只能进入自己的海湾。")
    const row = local ? { ...record, ...local.read(whale) } : record
    const now = Date.now()
    const state: BayState = row.payload ? JSON.parse(row.payload) : arrive(now)
    const result = { state, now, created: row.created }
    if (row.payload && op === undefined && (state.away?.back ?? state.next) > now) return result
    let friends: Contact[] = []
    if ((state.away?.back ?? state.next) <= now) {
      friends = await rows(
        `SELECT a.recipient AS id,CASE WHEN a.at>b.at THEN a.at ELSE b.at END AS since
    FROM bonds a JOIN bonds b ON b.sender=a.recipient AND b.recipient=a.sender
    WHERE a.sender=? ORDER BY a.recipient`,
        whale,
      )
    }
    advance(state, whale, now, friends)
    if (op !== undefined && !changeBay(state, op))
      throw new Problem("请检查行囊、藏品或信件。最多可珍藏 30 张明信片。")
    const payload = JSON.stringify(state)
    if (row.payload === payload) return result
    if (local) {
      // Looking up mutuals may have yielded to a dismissal or account claim.
      if (!(await owned())) throw new Problem("只能进入自己的海湾。")
      if (local.save(whale, row.revision, payload)) return result
      continue
    }
    const write = row.payload
      ? sql(
          "UPDATE bay_state SET payload=?,revision=revision+1 WHERE whale=? AND revision=? AND EXISTS (SELECT 1 FROM whales WHERE id=? AND owner=?)",
          payload,
          whale,
          row.revision,
          whale,
          owner,
        )
      : sql(
          "INSERT OR IGNORE INTO bay_state(whale,revision,payload) SELECT id,1,? FROM whales WHERE id=? AND owner=?",
          payload,
          whale,
          owner,
        )
    if ((await write.run()).meta.changes) return result
  }
  throw new Problem("海湾正在更新，请稍后再试。")
}
