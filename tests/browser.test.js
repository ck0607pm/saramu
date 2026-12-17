import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { stepAdventure } from '../src/gameState.js'
import { EGG, EXIT, HUB_PORTAL, HUB_SPAWN } from '../src/map.js'
import { equipPassive } from '../src/skills.js'
import { SAVE_KEY, VERSION } from '../src/storage.js'
import { denseWaveTen, fixture } from './scenes.js'

const root = resolve(import.meta.dirname, '..')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wav': 'audio/wav' }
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

async function clickField(page, point) {
  const field = await page.locator('#dungeon').boundingBox()
  await page.mouse.click(field.x + field.width * point.x / 480, field.y + field.height * point.y / 270)
}

async function putSave(page, snapshot) {
  await page.evaluate(([key, snapshot]) => localStorage.setItem(key, JSON.stringify(snapshot)), [SAVE_KEY, snapshot])
  await page.reload()
}

function readLayoutBoxes() {
  const rect = el => {
    const r = el.getBoundingClientRect()
    return [r.x, r.y, r.width, r.height]
  }
  return {
    header: rect(document.querySelector('.play-header')),
    hud: rect(document.querySelector('.play-hud')),
    dungeon: rect(document.querySelector('#dungeon')),
    slots: [...document.querySelectorAll('.spell-slot')].map(rect),
  }
}

function assertSameBoxes(expected, actual, label) {
  const compare = (a, b, name) => {
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(a[i] - b[i]) <= .5, `${label} ${name}[${i}] shifted from ${a[i]} to ${b[i]}`)
    }
  }
  for (const key of ['header', 'hud', 'dungeon']) compare(expected[key], actual[key], key)
  assert.equal(actual.slots.length, expected.slots.length, `${label} slot count`)
  for (let i = 0; i < expected.slots.length; i++) compare(expected.slots[i], actual.slots[i], `slot ${i}`)
}

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  test(`${name} desktop menu, hub, pause, refresh, multi-tab ownership and settlement`, { timeout: 90_000 }, async () => {
    const browser = await engine.launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
      const page = await context.newPage()
      const errors = errorsIn(page)
      await page.goto(url)
      await see(page, '#game-title')
      assert.match(await page.locator('#new-game').innerText(), /前往初始地圖/)
      assert.equal(await page.locator('#continue-game').isDisabled(), true)
      await click(page, 'new-game')
      await see(page, '#dungeon')
      assert.equal(await page.locator('#dungeon').evaluate(canvas => canvas.getContext('2d').imageSmoothingEnabled), false)
      const bounds = await page.locator('#dungeon').boundingBox()
      assert.ok(bounds.width > 960)
      assert.equal(await page.locator('#room-name').innerText(), '初始地圖')
      assert.equal(await page.locator('#room-count').innerText(), '整備空間')
      assert.equal(await page.locator('#wave').innerText(), '準備階段')
      assert.match(await page.locator('#wave-status').innerText(), /穿過右側黑洞/)
      await see(page, '#exit-label')
      assert.equal(await page.locator('#exit-label').innerText(), '開始冒險')
      assert.equal(await page.locator('#gather-label').count(), 0)
      assert.equal(await page.locator('#return-label').count(), 0)
      assert.ok(await page.locator('#battle-guide').isHidden())
      assert.match(await page.locator('#pause').innerText(), /系統/)
      assert.equal(await page.locator('#shield-row').getAttribute('data-inactive'), 'true')

      await clickField(page, { x: HUB_SPAWN.x + 39, y: HUB_SPAWN.y })
      await page.waitForFunction(() => document.activeElement.id === 'dungeon')
      await page.keyboard.press('1')
      const cooldown = await (await page.waitForFunction(() => {
        const slot = document.querySelector('[data-cast="0"][data-state="cooldown"]')
        const bar = slot?.querySelector('progress.cooldown-bar')
        const state = slot?.querySelector('.slot-state')
        if (!slot || !bar || !(bar.value > 0) || !state) return null
        const barStyle = getComputedStyle(bar)
        const stateStyle = getComputedStyle(state)
        return {
          value: bar.value,
          max: bar.max,
          barVisible: !bar.hidden && barStyle.display !== 'none' && barStyle.visibility !== 'hidden',
          text: state.textContent,
          stateHidden: state.hidden || stateStyle.display === 'none' || stateStyle.visibility === 'hidden',
        }
      })).jsonValue()
      assert.ok(cooldown.value > 0 && cooldown.max > 0 && cooldown.barVisible, JSON.stringify(cooldown))
      assert.equal(cooldown.text, '')
      assert.equal(cooldown.stateHidden, true)
      await page.waitForFunction(() => Number(document.querySelector('#mana-bar').value) < 60)
      await page.waitForTimeout(500)
      await page.keyboard.press('m')
      await see(page, '#management[open]')
      assert.equal(await page.locator('#panel-title').innerText(), '系統 · 自動存檔')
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
      assert.equal(await page.locator('#panel-title').innerText(), '系統 · 能力')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'resume')
      await page.locator('#pause').evaluate(button => button.focus())
      assert.equal(await page.evaluate(() => document.activeElement.id), 'resume')
      // WebKit on macOS uses Option+Tab to include buttons in sequential focus navigation.
      const tab = name === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'
      for (let i = 0; i < 3; i++) await page.keyboard.press(tab)
      assert.ok(await page.evaluate(() => document.querySelector('#management').contains(document.activeElement)))

      const guideTab = page.locator('#panel-nav [data-panel="guide"]')
      assert.equal(await guideTab.innerText(), '新手說明')
      await guideTab.click()
      assert.equal(await page.locator('#panel-title').innerText(), '系統 · 新手說明')
      assert.equal(await page.locator('#panel-content .guide-section').count(), 4)

      await page.locator('#panel-nav [data-panel="keys"]').click()
      await page.locator('[data-bind="up"]').click()
      await page.keyboard.press('ArrowUp')
      await textIs(page, '#panel-status', '保留按鍵')
      await page.keyboard.press('d')
      await textIs(page, '#panel-status', '已用於向右')
      await page.keyboard.press('u')
      await textIs(page, '#panel-status', '已更新向上鍵')
      const firstSave = await saved(page)
      assert.equal(firstSave.version, VERSION)
      assert.equal(firstSave.progress.keys.up, 'KeyU')
      assert.equal(firstSave.adventure.phase, 'hub')
      assert.ok(Math.abs(firstSave.adventure.player.x - (HUB_SPAWN.x + 39)) < 1)
      assert.ok(Math.abs(firstSave.adventure.player.y - HUB_SPAWN.y) < 1)

      const other = await context.newPage()
      await other.goto(url)
      await click(other, 'continue-game')
      await textIs(other, '#menu-status', '另一分頁正在遊玩')
      await page.bringToFront()
      await see(page, '#management[open]')
      await page.reload()
      await click(page, 'continue-game')
      await see(page, '#dungeon')
      assert.equal(await page.locator('#wave').innerText(), '準備階段')
      assert.equal((await saved(page)).progress.keys.up, 'KeyU')

      await clickField(page, HUB_PORTAL)
      await textIs(page, '#wave', '第 1 / 10 場')
      await textIs(page, '#room-count', '房間 1 / 5')
      await hide(page, '#exit-label')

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
      assert.equal(replacement.adventure.phase, 'hub')
      assert.equal(replacement.adventure.player.x, HUB_SPAWN.x)
      assert.equal(replacement.adventure.wave, 0)
      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      await see(page, '#menu')

      const legacy = JSON.parse(await readFile(new URL('./fixtures/pre-polish-v1.json', import.meta.url), 'utf8'))
      await putSave(page, legacy)
      await click(page, 'continue-game')
      await textIs(page, '#room-name', '守塔房')
      await textIs(page, '#egg-text', '100 / 100')
      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      await see(page, '#menu')
      const migrated = await saved(page)
      assert.equal(migrated.version, VERSION)
      assert.equal(migrated.progress.gold, legacy.progress.gold)
      assert.equal(migrated.progress.best, legacy.progress.best)
      assert.deepEqual(migrated.progress.materials, legacy.progress.materials)
      assert.deepEqual(migrated.progress.keys, legacy.progress.keys)
      assert.deepEqual(migrated.progress.passives, [])
      assert.equal(migrated.adventure.roomIndex, 1)
      assert.equal(migrated.adventure.egg.hits, 0)
      assert.equal(migrated.adventure.player.passive, null)
      assert.equal(Object.hasOwn(migrated.adventure.player, 'passives'), false)

      const legacyWithPassives = structuredClone(legacy)
      legacyWithPassives.progress.passives = ['power', 'split']
      legacyWithPassives.adventure.player.passives = ['split', null, null]
      await putSave(page, legacyWithPassives)
      await click(page, 'continue-game')
      await see(page, '#dungeon')
      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      await see(page, '#menu')
      const dropped = await saved(page)
      assert.deepEqual(dropped.progress.passives, [])
      assert.equal(dropped.adventure.player.passive, null)

      const final = fixture(10)
      final.adventure.enemies = [{ ...final.adventure.enemies[0], hp: 1, x: 88, y: 136 }]
      await putSave(page, final)
      await click(page, 'continue-game')
      await see(page, '#dungeon')
      await page.keyboard.press('1')
      await see(page, '#results')
      assert.equal(await page.locator('#result-title').innerText(), '守護結局')
      assert.equal(await page.locator('#result-best').innerText(), '10 / 10')
      assert.equal((await saved(page)).adventure, null)
      await click(page, 'return-menu')
      assert.equal(await page.locator('#menu-best').innerText(), '10 / 10')

      const brokenFinal = fixture(10)
      brokenFinal.adventure.towerOutcome = 'broken'
      brokenFinal.adventure.enemies = [{ ...brokenFinal.adventure.enemies[0], hp: 1, x: 88, y: 136 }]
      await putSave(page, brokenFinal)
      await click(page, 'continue-game')
      await see(page, '#dungeon')
      await page.keyboard.press('1')
      await see(page, '#results')
      assert.equal(await page.locator('#result-title').innerText(), '蛋破裂結局')
      assert.equal((await saved(page)).adventure, null)
      await click(page, 'return-menu')

      const doomed = fixture(1)
      doomed.progress.gold = 345
      doomed.progress.best = 7
      doomed.adventure.player.hp = 1
      Object.assign(doomed.adventure.enemies[0], { x: 59, y: 136 })
      await putSave(page, doomed)
      await click(page, 'continue-game')
      await textIs(page, '#room-name', '初始地圖')
      await see(page, '#dungeon')
      assert.ok(await page.locator('#results').isHidden())
      await textIs(page, '#wave', '準備階段')
      await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.adventure?.phase === 'hub', SAVE_KEY)
      const afterDeath = await saved(page)
      assert.equal(afterDeath.version, VERSION)
      assert.equal(afterDeath.adventure.phase, 'hub')
      assert.equal(afterDeath.adventure.wave, 0)
      assert.equal(afterDeath.adventure.player.x, HUB_SPAWN.x)
      assert.equal(afterDeath.progress.gold, 345)
      assert.equal(afterDeath.progress.best, 7)
      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      await see(page, '#menu')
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
      for (let i = 0; i < 22000; i++) {
        const { run, progress } = observeAdventure()
        if (run.result) return { status: run.result, ending: run.ending, completed: run.completed, tower, seconds: run.time }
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
    assert.equal(result.ending, 'guardian')
    assert.equal(result.completed, 10)
    assert.ok(result.tower < 100)
    await see(page, '#results')
    assert.equal(await page.locator('#result-title').innerText(), '守護結局')
    assert.equal((await saved(page)).progress.best, 10)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})

test('auto-allocate, single passive binding and layout stability', async () => {
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const errors = errorsIn(page)
    await page.goto(url)

    const hub = fixture(0)
    hub.progress.gold = 1500
    await putSave(page, hub)
    await click(page, 'continue-game')
    await see(page, '#dungeon')
    await click(page, 'pause')
    await see(page, '#management[open]')
    assert.equal(await page.locator('[data-auto-toggle]').isDisabled(), true)
    await page.locator('[data-auto-add="strength"]').click()
    await page.locator('[data-auto-add="spirit"]').click()
    assert.deepEqual((await saved(page)).progress.autoAllocate.order, ['strength', 'spirit'])
    await page.locator('[data-auto-toggle]').check()
    assert.equal((await saved(page)).progress.autoAllocate.enabled, true)
    await page.locator('[data-auto-move="spirit"][data-dir="-1"]').click()
    assert.deepEqual((await saved(page)).progress.autoAllocate.order, ['spirit', 'strength'])

    await page.locator('#panel-nav [data-panel="shop"]').click()
    await page.locator('[data-category="passives"]').click()
    await page.locator('[data-buy="split"]').click()
    assert.deepEqual((await saved(page)).progress.passives, ['split'])
    assert.equal((await saved(page)).progress.gold, 500)

    await page.locator('#panel-nav [data-panel="equipment"]').click()
    await page.locator('[data-passive-field="id"]').selectOption('split')
    await page.locator('[data-passive-field="spell"]').selectOption('bolt')
    assert.deepEqual((await saved(page)).adventure.player.passive, { id: 'split', spell: 'bolt' })

    await page.reload()
    await click(page, 'continue-game')
    await click(page, 'pause')
    const persisted = await saved(page)
    assert.deepEqual(persisted.progress.autoAllocate, { enabled: true, order: ['spirit', 'strength'], index: 0 })
    assert.deepEqual(persisted.adventure.player.passive, { id: 'split', spell: 'bolt' })
    await page.locator('[data-auto-remove="strength"]').click()
    assert.deepEqual((await saved(page)).progress.autoAllocate.order, ['spirit'])
    await page.locator('#panel-nav [data-panel="equipment"]').click()
    assert.equal(await page.locator('[data-passive-field="id"]').inputValue(), 'split')
    assert.equal(await page.locator('[data-passive-field="spell"]').inputValue(), 'bolt')
    await page.locator('#panel-nav [data-panel="save"]').click()
    await page.locator('[data-command="menu"]').click()

    await putSave(page, fixture(1))
    await click(page, 'continue-game')
    await see(page, '#viewport #battle-guide')
    const inactiveShield = await page.locator('#shield-row').evaluate(el => ({
      inactive: el.dataset.inactive,
      visibility: getComputedStyle(el).visibility,
      height: el.getBoundingClientRect().height,
    }))
    assert.equal(inactiveShield.inactive, 'true')
    assert.equal(inactiveShield.visibility, 'hidden')
    assert.ok(inactiveShield.height > 0)

    const baseline = await page.evaluate(readLayoutBoxes)
    await page.keyboard.down('KeyD')
    await page.waitForFunction(() => !document.querySelector('#battle-guide').textContent.includes('移動'))
    await page.keyboard.up('KeyD')
    await page.keyboard.down('Digit1')
    const duringCooldown = await (await page.waitForFunction(() => {
      const slot = document.querySelector('[data-cast="0"][data-state="cooldown"]')
      const guide = document.querySelector('#battle-guide')
      if (!slot || !guide?.hidden) return null
      const rect = el => {
        const r = el.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height]
      }
      return {
        header: rect(document.querySelector('.play-header')),
        hud: rect(document.querySelector('.play-hud')),
        dungeon: rect(document.querySelector('#dungeon')),
        slots: [...document.querySelectorAll('.spell-slot')].map(rect),
      }
    })).jsonValue()
    await page.keyboard.up('Digit1')
    assertSameBoxes(baseline, duringCooldown, 'cooldown + guide dismissed')
    await page.waitForSelector('[data-cast="0"][data-state="ready"]')
    assertSameBoxes(baseline, await page.evaluate(readLayoutBoxes), 'after cooldown')

    await page.keyboard.press('m')
    await page.locator('[data-command="menu"]').click()
    const shielded = fixture(1)
    shielded.adventure.player.decoy = true
    shielded.adventure.player.shield = 80
    await putSave(page, shielded)
    await click(page, 'continue-game')
    await see(page, '#dungeon')
    const activeShield = await page.locator('#shield-row').evaluate(el => ({
      inactive: el.dataset.inactive,
      visibility: getComputedStyle(el).visibility,
    }))
    assert.deepEqual(activeShield, { inactive: 'false', visibility: 'visible' })
    assertSameBoxes(baseline, await page.evaluate(readLayoutBoxes), 'shield row active')

    await click(page, 'pause')
    await see(page, '#management[open]')
    for (const tab of ['pause', 'equipment', 'craft', 'shop', 'keys', 'guide', 'save']) {
      await page.locator(`#panel-nav [data-panel="${tab}"]`).click()
      await page.waitForFunction(
        id => document.querySelector(`#panel-nav [data-panel="${id}"]`)?.getAttribute('aria-current') === 'page',
        tab,
      )
      assertSameBoxes(baseline, await page.evaluate(readLayoutBoxes), `panel ${tab}`)
    }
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
    const passives = page.locator('[data-category="passives"]')
    await passives.click()
    assert.equal(await passives.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('#panel-content [data-buy]').count(), 4)
    assert.equal(await page.locator('#panel-content').evaluate(el => el.scrollTop), 0)
    await click(page, 'resume')
    await shop.click()
    assert.equal(await page.locator('[data-category="recovery"]').getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Escape')
    await hide(page, '#management[open]')
  } finally {
    await browser.close()
  }
})

test('first-room hints, held casting and audio follow input, preferences and visibility', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    // Observe real nodes without changing their playback or the game's clock.
    await page.addInitScript(() => {
      const probe = window.soundProbe = { loops: 0, peakLoops: 0, voices: 0, peakVoices: 0, pitches: [], lengths: [] }
      const NativeContext = window.AudioContext
      window.AudioContext = class extends NativeContext {
        constructor() { super(); probe.context = this }
        createBufferSource() {
          const source = super.createBufferSource()
          const start = source.start.bind(source), stop = source.stop.bind(source)
          source.start = (...args) => {
            if (source.loop) {
              probe.peakLoops = Math.max(++probe.loops, probe.peakLoops)
              probe.lengths.push(source.buffer.duration)
            }
            return start(...args)
          }
          source.stop = (...args) => { if (source.loop) probe.loops--; return stop(...args) }
          return source
        }
        createOscillator() {
          const node = super.createOscillator()
          const start = node.start.bind(node)
          node.start = (...args) => {
            probe.pitches.push(node.type)
            probe.peakVoices = Math.max(probe.peakVoices, ++probe.voices)
            node.addEventListener('ended', () => probe.voices--)
            return start(...args)
          }
          return node
        }
      }
    })
    await page.goto(url)
    assert.equal(await page.evaluate(() => Boolean(soundProbe.context)), false)
    const snap = fixture(1)
    snap.progress.keys.spell1 = 'KeyJ'
    snap.progress.keys.right = 'KeyL'
    await putSave(page, snap)
    await page.locator('#menu [data-settings]').click()
    await page.waitForFunction(() => soundProbe.context?.state === 'running' && soundProbe.loops === 1)
    const music = page.locator('#music-volume')
    await music.focus()
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowRight')
    assert.equal(await music.inputValue(), '1')
    await page.locator('#effects-volume').focus()
    await page.keyboard.press('End')
    await page.locator('[data-pref="muted"]').check()
    await page.waitForFunction(() => soundProbe.loops === 0 && soundProbe.context.state === 'suspended')
    await page.reload()
    await page.locator('#menu [data-settings]').click()
    assert.equal(await music.inputValue(), '1')
    assert.equal(await page.locator('#effects-volume').inputValue(), '100')
    assert.ok(await page.locator('[data-pref="muted"]').isChecked())
    assert.deepEqual(await saved(page), snap)
    await page.locator('[data-pref="muted"]').uncheck()
    await page.waitForFunction(() => soundProbe.loops === 1)
    await page.locator('#settings button[autofocus]').click()
    await click(page, 'continue-game')
    await textIs(page, '#battle-guide', 'L')
    await textIs(page, '#battle-guide', 'J')
    await page.keyboard.down('KeyL')
    await page.waitForFunction(() => !document.querySelector('#battle-guide').textContent.includes('移動'))
    await page.keyboard.up('KeyL')
    await page.keyboard.down('KeyJ')
    await hide(page, '#battle-guide')
    await see(page, '[data-cast="0"][data-state="cooldown"]')
    await page.waitForFunction(() => soundProbe.pitches.filter(type => type === 'sine').length >= 3)
    await page.keyboard.up('KeyJ')
    await page.waitForSelector('[data-cast="0"][data-state="ready"]')
    await click(page, 'pause')
    await page.waitForFunction(() => soundProbe.context.state === 'suspended' && soundProbe.loops === 0)
    await click(page, 'resume')
    await page.waitForFunction(() => soundProbe.context.state === 'running' && soundProbe.loops === 1)

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForFunction(() => soundProbe.context.state === 'suspended' && soundProbe.loops === 0)
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
    await see(page, '#management[open]')
    assert.equal(await page.evaluate(() => soundProbe.loops), 0)
    await click(page, 'resume')
    await page.waitForFunction(() => soundProbe.loops === 1)
    const observed = await page.evaluate(() => ({ peak: soundProbe.peakLoops, durations: new Set(soundProbe.lengths).size }))
    assert.deepEqual(observed, { peak: 1, durations: 2 })
    await page.reload()
    await click(page, 'continue-game')
    await see(page, '#dungeon')
    assert.ok(await page.locator('#battle-guide').isHidden())

    // A dry cast leaves the first-room lesson pending and produces no repeated popup.
    await page.keyboard.press('m')
    await page.locator('[data-command="menu"]').click()
    await see(page, '#menu')
    const dry = fixture(1)
    dry.adventure.player.mana = 0
    await putSave(page, dry)
    await page.locator('#menu [data-settings]').click()
    await click(page, 'reset-guide')
    await page.keyboard.press('Escape')
    await click(page, 'continue-game')
    await see(page, '[data-cast="0"][data-state="low"]')
    await page.keyboard.down('Digit1')
    await page.waitForTimeout(230)
    assert.ok(await page.locator('#notice').isHidden())
    assert.match(await page.locator('#battle-guide').textContent(), /施放/)
    await page.keyboard.up('Digit1')
    await page.keyboard.press('m')
    await page.locator('[data-command="menu"]').click()
    await see(page, '#menu')
    const dense = fixture(1)
    dense.progress.passives = ['split']
    equipPassive(dense.progress, dense.adventure.player, 'split', 'bolt')
    for (const [i, enemy] of dense.adventure.enemies.entries()) {
      Object.assign(enemy, { x: 70 + i * 2, y: 136, hp: 250, maxHp: 250, speed: 0 })
    }
    await putSave(page, dense)
    await click(page, 'continue-game')
    await see(page, '#dungeon')
    await page.keyboard.down('Digit1')
    await page.waitForFunction(() => soundProbe.pitches.filter(wave => wave === 'triangle').length >= 4)
    await page.keyboard.up('Digit1')
    assert.ok(await page.evaluate(() => soundProbe.peakVoices >= 2 && soundProbe.peakVoices <= 6))
  } finally {
    await browser.close()
  }
})

test('muted tower outcomes, in-room gathering and gate labels lead to the next room', async () => {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
    await page.goto(url)
    await page.locator('#menu [data-settings]').click()
    await page.locator('[data-pref="muted"]').check()
    await page.keyboard.press('Escape')
    const tower = fixture(4)
    tower.adventure.enemies = [{ ...tower.adventure.enemies[0], x: 88, y: 136, hp: 1 }]
    await putSave(page, tower)
    await click(page, 'continue-game')
    await see(page, '#dungeon')
    await page.keyboard.press('1')
    await textIs(page, '#egg-text', '守塔成功')
    await see(page, '#exit-label')
    assert.equal(await page.locator('#gather-label').count(), 0)
    assert.equal(await page.locator('#return-label').count(), 0)

    const { adventure } = await saved(page)
    assert.equal(adventure.sprouts.length, 3)
    const nearestIndex = adventure.sprouts.reduce((best, point, i, list) =>
      Math.hypot(point.x - adventure.player.x, point.y - adventure.player.y)
        < Math.hypot(list[best].x - adventure.player.x, list[best].y - adventure.player.y) ? i : best, 0)
    await clickField(page, adventure.sprouts[nearestIndex])
    await page.waitForFunction(
      ([key, index]) => JSON.parse(localStorage.getItem(key))?.adventure?.sprouts?.[index]?.taken === true,
      [SAVE_KEY, nearestIndex],
    )
    assert.equal(await page.locator('#room-name').innerText(), '守塔房')
    await see(page, '#exit-label')
    await clickField(page, EXIT)
    await textIs(page, '#room-count', '房間 3')
    await hide(page, '#exit-label')

    await page.keyboard.press('m')
    await page.locator('[data-command="menu"]').click()
    await see(page, '#menu')
    const broken = fixture(3)
    broken.adventure.egg.hits = 99
    Object.assign(broken.adventure.enemies[0], { x: EGG.x + 15, y: EGG.y, attacksEgg: true })
    await putSave(page, broken)
    await click(page, 'continue-game')
    await textIs(page, '#egg-text', '蛋已破裂')
    assert.equal(await page.locator('#egg-health').evaluate(el => el.value), 0)
    assert.equal((await saved(page)).adventure.towerOutcome, 'broken')
  } finally {
    await browser.close()
  }
})

test('capture menu, hub, first battle, tower, pause, dense wave ten and endings at viewport scales', {
  skip: !process.env.CAPTURE_SCREENSHOTS, timeout: 120_000,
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
      const menuBottom = await page.locator('.menu-footer').boundingBox()
      assert.ok(menuBottom.y + menuBottom.height <= height + 1)
      await capture('menu')
      const cases = [['hub', 0], ['battle', 1], ['tower', 3], ['cleared', 2], ['wave-ten', 10]]
      for (const [name, wave] of cases) {
        const snapshot = wave === 10 ? denseWaveTen() : fixture(wave)
        if (name === 'cleared') {
          for (const enemy of snapshot.adventure.enemies) enemy.hp = 0
          stepAdventure(snapshot.adventure, snapshot.progress, {}, () => .5)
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
      const victory = fixture(10)
      victory.adventure.enemies = [{ ...victory.adventure.enemies[0], x: 88, y: 136, hp: 1 }]
      await putSave(page, victory)
      await click(page, 'continue-game')
      await see(page, '#dungeon')
      await page.keyboard.press('1')
      await see(page, '#results')
      assert.equal(await page.locator('#result-title').innerText(), '守護結局')
      for (const id of ['result-title', 'return-menu']) {
        const box = await page.locator('#' + id).boundingBox()
        assert.ok(box.y >= 0 && box.y + box.height <= height)
      }
      await capture('victory')
      await click(page, 'return-menu')
      const doomed = fixture(1)
      doomed.adventure.player.hp = 1
      Object.assign(doomed.adventure.enemies[0], { x: 59, y: 136 })
      await putSave(page, doomed)
      await click(page, 'continue-game')
      await textIs(page, '#room-name', '初始地圖')
      assert.ok(await page.locator('#results').isHidden())
      const hud = await page.locator('.play-hud').boundingBox()
      assert.ok(hud.y + hud.height <= height, `${width}×${height} at ${dpr}×, hub-return: HUD ends at ${hud.y + hud.height}`)
      await capture('hub-return')
      await page.keyboard.press('m')
      await page.locator('[data-command="menu"]').click()
      await context.close()
    }
  } finally {
    await browser.close()
  }
})
