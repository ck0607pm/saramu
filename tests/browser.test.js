import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { cast } from '../src/combat.js'
import { newAdventure, stepAdventure } from '../src/gameState.js'
import { activeRoom, EXIT } from '../src/map.js'
import { createProgress, SAVE_KEY } from '../src/storage.js'
import { seededRandom } from './pilot.js'

const root = resolve(import.meta.dirname, '..')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname
  if (path === '/away') {
    response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>History test</title>')
    return
  }
  const file = resolve(root, path === '/' ? './index.html' : '.' + path)
  if (!file.startsWith(root + sep) || !types[extname(file)]) {
    response.writeHead(404).end()
    return
  }
  try {
    const data = await readFile(file)
    response.writeHead(200, { 'Content-Type': types[extname(file)] }).end(data)
  } catch {
    response.writeHead(404).end()
  }
})

let url
before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + server.address().port
})
after(() => new Promise(resolve => server.close(resolve)))

const click = (page, id) => page.locator('#' + id).click()
const see = (page, selector) => page.locator(selector).waitFor({ state: 'visible' })
const hide = (page, selector) => page.locator(selector).waitFor({ state: 'hidden' })
const textIs = (page, selector, text) =>
  page.waitForFunction(([selector, text]) => document.querySelector(selector)?.textContent.includes(text), [selector, text])
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY)
const errorsIn = page => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  return errors
}

function fixture(wave, progress = createProgress()) {
  const random = seededRandom(39)
  const adventure = newAdventure(random)
  while (adventure.wave < wave) {
    if (adventure.phase === 'combat') for (const enemy of adventure.enemies) enemy.hp = 0
    if (adventure.phase === 'cleared') Object.assign(adventure.player, EXIT)
    stepAdventure(adventure, progress, {}, random)
  }
  return { version: 1, savedAt: 1, adventure, progress }
}

async function putSave(page, snapshot) {
  await page.evaluate(([key, snapshot]) => localStorage.setItem(key, JSON.stringify(snapshot)), [SAVE_KEY, snapshot])
  await page.reload()
}

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  test(`${name} desktop menu, pause, refresh, multi-tab ownership and settlement`, { timeout: 40_000 }, async () => {
    const browser = await engine.launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
      const page = await context.newPage()
      const errors = errorsIn(page)
      await page.goto(url)
      await see(page, '#game-title')
      assert.equal(await page.locator('#continue-game').isDisabled(), true)
      await click(page, 'new-game')
      await see(page, '#dungeon')
      assert.equal(await page.locator('#dungeon').evaluate(canvas => canvas.getContext('2d').imageSmoothingEnabled), false)
      const bounds = await page.locator('#dungeon').boundingBox()
      assert.ok(bounds.width > 960)
      await page.mouse.click(bounds.x + bounds.width * 87 / 480, bounds.y + bounds.height * 136 / 270)
      await page.waitForFunction(() => document.activeElement.id === 'dungeon')
      await page.keyboard.press('1')
      await page.waitForFunction(() => Number(document.querySelector('#mana-bar').value) < 60)
      await page.waitForTimeout(450)
      await page.keyboard.press('m')
      await see(page, '#management[open]')
      assert.equal(await page.locator('#panel-title').innerText(), '自動存檔')
      const pausedMana = await page.locator('#mana-bar').getAttribute('value')
      await page.keyboard.down('ArrowLeft')
      await page.waitForTimeout(170)
      await page.keyboard.up('ArrowLeft')
      assert.equal(await page.locator('#mana-bar').getAttribute('value'), pausedMana)
      await page.keyboard.press('Escape')
      await hide(page, '#management[open]')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'dungeon')

      await page.keyboard.press('Escape')
      await see(page, '#management[open]')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'resume')
      await page.locator('#pause').evaluate(button => button.focus())
      assert.equal(await page.evaluate(() => document.activeElement.id), 'resume')
      // WebKit on macOS uses Option+Tab to include buttons in sequential focus navigation.
      const tab = name === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'
      for (let i = 0; i < 3; i++) await page.keyboard.press(tab)
      assert.ok(await page.evaluate(() => document.querySelector('#management').contains(document.activeElement)))
      await page.locator('#panel-nav [data-panel="keys"]').click()
      await page.locator('[data-bind="up"]').click()
      await page.keyboard.press('ArrowUp')
      await textIs(page, '#panel-status', '保留按鍵')
      await page.keyboard.press('d')
      await textIs(page, '#panel-status', '已用於向右')
      await page.keyboard.press('u')
      await textIs(page, '#panel-status', '已更新向上鍵')
      const firstSave = await saved(page)
      assert.equal(firstSave.progress.keys.up, 'KeyU')
      assert.ok(Math.abs(firstSave.adventure.player.x - 87) < 1)
      assert.ok(Math.abs(firstSave.adventure.player.y - 136) < 1)

      const other = await context.newPage()
      await other.goto(url)
      await click(other, 'continue-game')
      await textIs(other, '#menu-status', '另一分頁正在遊玩')
      await page.bringToFront()
      await see(page, '#management[open]')
      await page.reload()
      await click(page, 'continue-game')
      await see(page, '#dungeon')
      assert.match(await page.locator('#wave').innerText(), /第 1 \/ 10 場/)
      assert.equal((await saved(page)).progress.keys.up, 'KeyU')

      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      await see(page, '#menu')
      assert.equal(await page.locator('#menu-move-keys').innerText(), 'U / A / S / D')
      const beforeOverwrite = await saved(page)
      await click(page, 'new-game')
      await see(page, '#overwrite[open]')
      assert.equal(await page.evaluate(() => document.activeElement.value), 'cancel')
      await page.keyboard.press('Escape')
      await hide(page, '#overwrite[open]')
      assert.deepEqual(await saved(page), beforeOverwrite)

      await click(other, 'continue-game')
      await see(other, '#dungeon')
      await other.keyboard.press('m')
      await other.locator('[data-command="menu"]').click()
      await see(other, '#menu')
      await other.close()

      await click(page, 'new-game')
      await see(page, '#overwrite[open]')
      await page.locator('#overwrite [value="confirm"]').click()
      await see(page, '#dungeon')
      const replacement = await saved(page)
      assert.equal(replacement.progress.keys.up, 'KeyU')
      assert.equal(replacement.adventure.player.x, 48)
      assert.equal(replacement.adventure.wave, 1)
      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      await see(page, '#menu')

      const final = fixture(10)
      const enemy = final.adventure.enemies[0]
      final.adventure.enemies = [{ ...enemy, hp: 1, x: 88, y: 136 }]
      await putSave(page, final)
      await click(page, 'continue-game')
      await see(page, '#dungeon')
      await page.keyboard.press('1')
      await see(page, '#results')
      assert.equal(await page.locator('#result-title').innerText(), '冒險勝利')
      assert.equal(await page.locator('#result-best').innerText(), '10 / 10')
      assert.equal((await saved(page)).adventure, null)
      await click(page, 'return-menu')
      assert.equal(await page.locator('#menu-best').innerText(), '10 / 10')

      const doomed = fixture(1)
      doomed.adventure.player.hp = 1
      Object.assign(doomed.adventure.enemies[0], { x: 59, y: 136 })
      await putSave(page, doomed)
      await click(page, 'continue-game')
      await see(page, '#results')
      assert.equal(await page.locator('#result-title').innerText(), '冒險失敗')
      assert.equal((await saved(page)).adventure, null)
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  })
}

test('background confirmation and history restoration reload the latest snapshot', { timeout: 20_000 }, async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--disable-back-forward-cache'] })
  try {
    const context = await browser.newContext()
    const page = await context.newPage()
    const other = await context.newPage()
    await page.goto(url)
    await other.goto(url)
    await page.bringToFront()
    await click(page, 'new-game')
    await see(page, '#dungeon')

    // Headless tabs can report both documents visible, so drive the lifecycle events explicitly.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const hidden = await saved(page)
    await page.waitForTimeout(240)
    assert.deepEqual(await saved(page), hidden)
    await page.evaluate(() => {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await textIs(page, '#panel-status', '切到背景')
    await page.keyboard.press('Escape')
    await see(page, '#management[open]')
    await click(page, 'resume')
    await hide(page, '#management[open]')

    await page.goto(url + '/away')
    await click(other, 'continue-game')
    await see(other, '#dungeon')
    await other.keyboard.press('m')
    await other.locator('[data-command="menu"]').click()
    await see(other, '#menu')
    await other.evaluate(key => {
      const snapshot = JSON.parse(localStorage.getItem(key))
      snapshot.progress.gold += 40
      localStorage.setItem(key, JSON.stringify(snapshot))
    }, SAVE_KEY)
    await page.goBack()
    await textIs(page, '#gold', '40 金幣')
    await textIs(page, '#panel-status', '冒險已暫停')
  } finally {
    await browser.close()
  }
})

test('Chromium can clear all ten waves through the browser controls', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = errorsIn(page)
    // Expose observation only in this test response. The pilot changes the game through inputs.
    await page.route('**/src/game.js', async route => {
      const response = await route.fetch()
      await route.fulfill({ response, body: await response.text()
        + '\nglobalThis.observeAdventure = () => ({ run, progress: snapshot.progress });' })
    })
    await page.addInitScript(() => {
      let current
      let timestamp = 0
      let seed = 39
      Math.random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
      }
      window.requestAnimationFrame = callback => { current = callback; return 1 }
      window.advanceAdventure = () => {
        timestamp += 1000 / 60
        current(timestamp)
      }
    })
    await page.goto(url)
    await click(page, 'new-game')
    await see(page, '#dungeon')
    const result = await page.evaluate(async () => {
      const { pilot } = await import('/tests/pilot.js')
      const canvas = document.querySelector('#dungeon')
      const dialog = document.querySelector('#management')
      let previousDirection = []
      const key = (code, type = 'keydown') => canvas.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }))
      const releaseMovement = () => {
        for (const code of previousDirection) key(code, 'keyup')
        previousDirection = []
      }
      async function closePanel() {
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }))
        document.querySelector('#resume').click()
        await closed
        advanceAdventure()
      }
      let tower
      advanceAdventure()
      for (let i = 0; i < 20000; i++) {
        const { run, progress } = observeAdventure()
        if (run.result) return { status: run.result, completed: run.completed, tower, seconds: run.time }
        if (run.egg && run.phase === 'cleared') tower ??= run.egg.hits
        if (run.player.points) {
          releaseMovement()
          document.querySelector('#pause').click()
          const stat = run.player.level % 3 === 0 ? 'spirit' : 'strength'
          document.querySelector('[data-stat="' + stat + '"]').click()
          await closePanel()
        }
        const action = pilot(run, progress)
        if (action.potion) {
          releaseMovement()
          document.querySelector('#pause').click()
          document.querySelector('#panel-nav [data-panel="shop"]').click()
          document.querySelector('[data-resource="hp"][data-tier="0"]').click()
          await closePanel()
        }
        const direction = []
        if (action.dx) direction.push(action.dx > 0 ? 'ArrowRight' : 'ArrowLeft')
        if (action.dy) direction.push(action.dy > 0 ? 'ArrowDown' : 'ArrowUp')
        for (const code of previousDirection) if (!direction.includes(code)) key(code, 'keyup')
        for (const code of direction) if (!previousDirection.includes(code)) key(code)
        previousDirection = direction
        if (action.destination) {
          const rect = canvas.getBoundingClientRect()
          canvas.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true, clientX: rect.x + (action.destination.x / 480) * rect.width,
            clientY: rect.y + (action.destination.y / 270) * rect.height,
          }))
        }
        if (action.slots?.length) {
          key('Digit1')
          key('Digit1', 'keyup')
        }
        advanceAdventure()
      }
      return { status: 'timeout', completed: observeAdventure().run.completed }
    })
    assert.equal(result.status, 'victory', JSON.stringify(result))
    assert.equal(result.completed, 10)
    assert.ok(result.tower < 100)
    await see(page, '#results')
    assert.equal((await saved(page)).progress.best, 10)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})

test('resized battlefield maps screen clicks to the same walkable destination', async () => {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.goto(url)
    for (const [width, height] of [[1920, 1080], [1280, 720], [1280, 680], [390, 844], [667, 375]]) {
      await putSave(page, fixture(1))
      await click(page, 'continue-game')
      await page.setViewportSize({ width, height })
      const field = await page.locator('#dungeon').boundingBox()
      const available = await page.locator('#viewport').boundingBox()
      assert.ok(Math.abs(field.width - Math.min(width, available.height * 16 / 9)) < 1)
      await page.mouse.click(field.x + field.width * 87 / 480, field.y + field.height * 136 / 270)
      await page.waitForTimeout(400)
      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      const { adventure } = await saved(page)
      assert.ok(Math.abs(adventure.player.x - 87) < 1 && Math.abs(adventure.player.y - 136) < 1)
    }
  } finally {
    await browser.close()
  }
})

test('shop previews, consecutive purchases and keyboard categories survive scrolling', async () => {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 667, height: 375 } })
    await page.goto(url)
    const snapshot = fixture(1)
    Object.assign(snapshot.adventure.player, { hp: 65, shield: 10, decoy: true, mana: 5 })
    snapshot.progress.materials.earth = 3
    snapshot.progress.gold = 35
    await putSave(page, snapshot)
    await click(page, 'continue-game')
    const shop = page.locator('#play [data-panel="shop"]')
    await shop.click()
    if (process.env.CAPTURE_SCREENSHOTS) {
      await mkdir('test-results/667x375-1x', { recursive: true })
      await page.screenshot({ path: 'test-results/667x375-1x/shop.png' })
    }
    const potion = page.locator('[data-resource="hp"][data-tier="0"]')
    const row = potion.locator('xpath=ancestor::div[@class="panel-row"]')
    assert.match(await row.innerText(), /65／100 → 95／100 · 回復 30/)
    assert.match(await row.innerText(), /10／100 → 40／100/)
    await potion.click()
    assert.match(await row.innerText(), /95／100 → 100／100 · 回復 5/)
    await potion.click()
    assert.match(await row.innerText(), /70／100 → 100／100/)
    await potion.click()
    assert.equal(await potion.isDisabled(), true)
    assert.match(await row.innerText(), /恢復已滿 · 金幣不足/)
    const result = await saved(page)
    assert.equal(result.adventure.player.hp, 100)
    assert.equal(result.adventure.player.shield, 100)
    assert.equal(result.progress.gold, 5)
    const category = page.locator('[data-category="materials"]')
    await category.focus()
    await page.keyboard.press('Enter')
    assert.equal(await category.getAttribute('aria-pressed'), 'true')
    const sell = page.locator('[data-sell="earth"]')
    await sell.scrollIntoViewIfNeeded()
    const position = await page.locator('#panel-content').evaluate(el => el.scrollTop)
    assert.ok(position > 0)
    await sell.click()
    assert.equal(await page.locator('#panel-content').evaluate(el => el.scrollTop), position)
    assert.equal(await category.getAttribute('aria-pressed'), 'true')
    await textIs(page, '#shop-balance', '持有 6 金幣')
    await page.locator('[data-category="passives"]').click()
    const content = page.locator('#panel-content')
    await content.evaluate(el => { el.scrollTop = el.scrollHeight })
    assert.ok(await content.evaluate(el => el.scrollTop > 0))
    await click(page, 'resume')
    await shop.click()
    assert.equal(await page.locator('[data-category="recovery"]').getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Escape')
    await hide(page, '#management[open]')
  } finally {
    await browser.close()
  }
})

test('capture menu, first battle, tower, pause and dense wave ten at desktop scales', {
  skip: !process.env.CAPTURE_SCREENSHOTS, timeout: 45_000,
}, async () => {
  const browser = await chromium.launch()
  try {
    for (const [width, height, dpr] of [[1280, 720, 1], [1920, 1080, 1], [1280, 720, 2], [390, 844, 1], [1280, 680, 1], [667, 375, 1]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr })
      const page = await context.newPage()
      await page.goto(url)
      const directory = `test-results/${width}x${height}-${dpr}x`
      await mkdir(directory, { recursive: true })
      const capture = name => page.screenshot({ path: `${directory}/${name}.png`, animations: 'disabled' })
      await capture('menu')
      const cases = [['battle', 1], ['tower', 3], ['cleared', 2], ['wave-ten', 10]]
      if (width === 390) cases.length = 1
      for (const [name, wave] of cases) {
        const snapshot = fixture(wave)
        if (name === 'cleared') {
          for (const enemy of snapshot.adventure.enemies) enemy.hp = 0
          stepAdventure(snapshot.adventure, snapshot.progress, {}, () => .5)
        }
        if (wave === 10) {
          snapshot.adventure.player.x = 210
          snapshot.adventure.player.y = 112
          snapshot.progress.passives = ['split', 'orbit', 'bounce']
          snapshot.adventure.player.passives = [...snapshot.progress.passives]
          for (let i = 0; i < 2; i++) {
            snapshot.adventure.player.attackCooldown = 0
            snapshot.adventure.player.fy = i ? 1 : 0
            cast(snapshot.adventure, activeRoom(snapshot.adventure), 0, [])
          }
        }
        await putSave(page, snapshot)
        await click(page, 'continue-game')
        await see(page, '#dungeon')
        const field = await page.locator('#dungeon').boundingBox()
        const available = await page.locator('#viewport').boundingBox()
        assert.ok(Math.abs(field.width - Math.min(width, available.height * 16 / 9)) < 1)
        assert.ok(Math.abs(field.height - field.width * 9 / 16) < 1)
        assert.ok(field.y >= available.y - 1 && field.y + field.height <= available.y + available.height + 1)
        assert.deepEqual(await page.locator('#play').boundingBox(), { x: 0, y: 0, width, height })
        if (wave === 10) await page.waitForTimeout(220)
        const hud = await page.locator('.play-hud').boundingBox()
        assert.ok(hud.y + hud.height <= height, `${width}×${height} at ${dpr}×, ${name}: HUD ends at ${hud.y + hud.height}`)
        await capture(name)
        if (wave === 1) {
          await click(page, 'pause')
          await see(page, '#management[open]')
          await capture('pause')
        }
        await page.reload()
      }
      await context.close()
    }
  } finally {
    await browser.close()
  }
})
