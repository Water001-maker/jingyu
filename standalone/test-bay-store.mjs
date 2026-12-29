// Exercise the two web entry points against the same fixture and reopen it.
import assert from "node:assert/strict"
import { chmodSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openBayStore } from "./bay-store.mjs"
const dir = mkdtempSync(join(tmpdir(), "deepocean-bay-"))
try {
  chmodSync(dir, 0o755)
  assert.throws(() => openBayStore(dir), /0700/)
  chmodSync(dir, 0o700)
  const a = openBayStore(dir),
    b = openBayStore(dir)
  assert.equal(a.read("test"), undefined)
  assert(a.save("test", undefined, "{}"))
  assert(!b.save("test", undefined, "stale"))
  assert.equal(b.read("test").revision, 1)
  assert(b.save("test", 1, '{"trips":1}'))
  assert(!a.save("test", 1, "stale"))
  assert.equal(a.read("test").revision, 2)
  assert.equal(b.read("other"), undefined)
  a.close()
  b.close()
  const c = openBayStore(dir)
  assert.equal(c.read("test").payload, '{"trips":1}')
  c.close()
  console.log("PASS · private directory, concurrent bay processes, stale writes, persistent restart")
} finally {
  rmSync(dir, { force: true, recursive: true })
}
