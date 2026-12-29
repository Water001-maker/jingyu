import assert from "node:assert/strict"
import { test } from "node:test"
import { paintWhales } from "./whale-model.mjs"

test("CPU model draws complete, distinct rasters even with the same theme", () => {
  for (const theme of ["", "blue ocean", "mint tides", "a soft sunset"]) {
    const rasters = new Set()
    for (let batch = 0; batch < 4; batch++) {
      const pictures = paintWhales(theme)
      assert.equal(pictures.length, 3)
      assert.equal(new Set(pictures).size, 3)
      for (const picture of pictures) {
        assert.match(picture, /^whale:art1:64:48:000000[a-f0-9]{36}:[A-G]{3072}$/)
        const pixels = picture.split(":").at(-1)
        const area = pixels.replaceAll("A", "").length
        assert(area > 700 && area < 1800)
        assert(pixels.includes("B") && pixels.includes("F"))
        rasters.add(pixels)
      }
    }
    // Palette-only variation cannot satisfy this check.
    assert(rasters.size > 6)
  }
})
