// Run against a local static server. Each pass replays the same two seconds of wave ten.
import { chromium } from 'playwright'
import { denseWaveTen } from '../tests/scenes.js'

const url = process.argv[2] || 'http://127.0.0.1:8000/'
const browser = await chromium.launch()
try {
  const samples = []
  for (let pass = 0; pass < 3; pass++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    await page.addInitScript(snapshot => {
      localStorage.setItem('saramu_save', JSON.stringify(snapshot))
      const schedule = window.requestAnimationFrame.bind(window)
      let time = 0
      let last = 0
      window.frameSamples = []
      window.requestAnimationFrame = callback => {
        if (callback.name !== 'frame') return schedule(callback)
        return schedule(timestamp => {
          const start = performance.now()
          callback(time += 1000 / 60)
          const cost = performance.now() - start
          if (!document.querySelector('#play').hidden && last) window.frameSamples.push([timestamp - last, cost])
          last = timestamp
        })
      }
    }, denseWaveTen())
    await page.goto(url)
    await page.locator('#continue-game').click()
    await page.waitForFunction(() => frameSamples.length >= 120, null, { polling: 150 })
    samples.push(...await page.evaluate(() => frameSamples.slice(15, 120)))
    await page.close()
  }
  function summarize(column) {
    const sorted = samples.map(row => row[column]).sort((a, b) => a - b)
    const percentile = n => Number(sorted[Math.ceil(sorted.length * n) - 1].toFixed(2))
    return { median: percentile(.5), p95: percentile(.95), max: percentile(1) }
  }
  console.log(JSON.stringify({ chromium: browser.version(), frames: samples.length, intervalMs: summarize(0), callbackMs: summarize(1) }, null, 2))
} finally {
  await browser.close()
}
