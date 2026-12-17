import { createAudio } from './audio.js'
import { changePreferences, PREFERENCES_KEY, readPreferences } from './preferences.js'
import { fixedClock, newAdventure, setDestination, stepAdventure } from './gameState.js'
import { HEIGHT, WIDTH } from './map.js'
import { allocatePoint, buyPotion } from './player.js'
import { createRenderer } from './render.js'
import { buyPassive, craft, equipPassive, isAttackSpell, sellMaterial, SPELLS, STATS } from './skills.js'
import { ACTION_NAMES, createWriter, DEFAULT_KEYS, readSave, SAVE_KEY, validKey, writeSave } from './storage.js'
import { byId, initSlots, labelKey, renderHud, renderMenu, renderPanel, renderResults, showScreen } from './ui.js'

const canvas = byId('dungeon')
const management = byId('management')
const overwrite = byId('overwrite')
const storage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
}
const settings = byId('settings')
const prefs = readPreferences(storage)
const audio = createAudio(prefs)
const writer = createWriter(navigator.locks)
const renderer = createRenderer(canvas)
const arrows = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const held = new Set()
const queued = new Set()
const input = { dx: 0, dy: 0, destination: null, slots: [] }
const important = new Set(['kill', 'wave', 'clear', 'reward', 'room', 'gather', 'egg', 'revive', 'enter', 'death'])

let snapshot = readSave(storage)
let run = null
let view = 'menu'
let panel = 'pause'
let shopCategory = 'recovery'
let waitingForKey = null
let lifecycle = 0
let starting = false
let overwritePending = false
let backgroundPause = false
let returningFromHistory = false
let saveMessage = ''
let menuMessage = ''
let panelMessage = ''
let notice = null
let nextSaveTime = 0

function syncScene() {
  if (document.hidden || returningFromHistory || backgroundPause || management.open) audio.scene(null)
  else if (view === 'results') audio.scene('results')
  else audio.scene(view === 'play' && (run.phase === 'combat' || run.phase === 'intermission') ? 'battle' : 'explore')
}

function unlockAudio(event) {
  if (event.isTrusted && !document.hidden) audio.unlock()
}
for (const type of ['pointerdown', 'click', 'keydown']) window.addEventListener(type, unlockAudio, true)

function renderSettings() {
  for (const input of settings.querySelectorAll('[data-pref]')) {
    const key = input.dataset.pref
    if (input.type === 'checkbox') input.checked = prefs[key]
    else {
      input.value = prefs[key]
      byId(key + '-level').textContent = prefs[key] + '%'
    }
  }
  byId('reset-guide').disabled = prefs.hints && !prefs.moved && !prefs.cast
}

settings.addEventListener('input', event => {
  const { type, checked, value, dataset } = event.target
  if (!dataset.pref) return
  changePreferences(storage, prefs, { [dataset.pref]: type === 'checkbox' ? checked : Number(value) })
  renderSettings()
  audio.settings()
})

function clearInput() {
  held.clear()
  queued.clear()
  input.destination = null
  clock.reset()
}

function save(adventure = run) {
  if (!writer.held || snapshot.error) return false
  const savedAt = writeSave(storage, snapshot.progress, adventure)
  if (savedAt === null) {
    saveMessage = '自動存檔失敗，請檢查瀏覽器的儲存設定後重試。'
    return false
  }
  snapshot.savedAt = savedAt
  snapshot.adventure = adventure
  nextSaveTime = (run?.time ?? 0) + 10
  saveMessage = ''
  return true
}

function refreshMenu() {
  if (view !== 'menu') return
  if (!writer.held && !starting) snapshot = readSave(storage)
  renderMenu(snapshot, menuMessage || null)
}

function markHistory(active) {
  if (Boolean(history.state?.saramuAdventure) !== active) {
    history.replaceState({ ...history.state, saramuAdventure: active }, '')
  }
}

function start(adventure, resumePaused = false) {
  run = adventure
  snapshot.adventure = adventure
  view = 'play'
  panel = 'pause'
  notice = null
  backgroundPause = resumePaused || document.hidden
  returningFromHistory = false
  saveMessage = snapshot.error || (!writer.held ? '此瀏覽器無法取得存檔鎖。本局進度僅保留在目前分頁。' : '')
  nextSaveTime = run.time + 10
  clearInput()
  renderer.reset()
  markHistory(true)
  showScreen(view)
  renderHud(run, snapshot.progress, saveMessage, '', prefs)
  syncScene()
  renderer.draw(run)
  canvas.focus({ preventScroll: true })
  if (backgroundPause && !document.hidden) openPanel('pause', '冒險已暫停。選擇「繼續冒險」恢復。')
}

async function begin(mode, fromHistory = false) {
  if (starting || (view !== 'menu' && !fromHistory) || overwritePending) return
  starting = true
  const requestId = lifecycle
  const status = await writer.acquire()
  if (requestId !== lifecycle) {
    writer.release()
    starting = false
    if (returningFromHistory) begin('continue', true)
    return
  }
  starting = false
  if (status === 'busy') {
    run = null
    view = 'menu'
    returningFromHistory = false
    backgroundPause = false
    markHistory(false)
    if (management.open) management.close()
    showScreen(view)
    syncScene()
    menuMessage = '另一分頁正在遊玩。請先從該分頁返回主選單，再繼續冒險。'
    refreshMenu()
    if (fromHistory) byId('continue-game').focus()
    return
  }

  snapshot = readSave(storage)
  menuMessage = ''
  if (mode === 'continue') {
    if (snapshot.adventure) {
      start(snapshot.adventure, fromHistory)
      return
    }
    writer.release()
    leaveForMenu(snapshot.error || '目前沒有進行中的冒險。')
    return
  }
  if (snapshot.adventure) {
    overwritePending = true
    overwrite.returnValue = ''
    overwrite.showModal()
  } else {
    start(newAdventure())
    save()
  }
}

function leaveForMenu(message = '') {
  clearInput()
  if (management.open) management.close()
  writer.release()
  run = null
  view = 'menu'
  panelMessage = ''
  backgroundPause = false
  returningFromHistory = false
  menuMessage = message
  markHistory(false)
  showScreen(view)
  syncScene()
  refreshMenu()
  const button = snapshot.adventure ? byId('continue-game') : byId('new-game')
  button.focus({ preventScroll: true })
}

function finish() {
  save(null)
  if (!saveMessage) writer.release()
  clearInput()
  view = 'results'
  markHistory(false)
  showScreen(view)
  renderResults(run, snapshot.progress, saveMessage)
  syncScene()
}

function simulate() {
  const keys = snapshot.progress.keys
  const active = action => held.has(keys[action]) || held.has(arrows[action])
  input.dx = Number(active('right')) - Number(active('left'))
  input.dy = Number(active('down')) - Number(active('up'))
  input.slots = [0, 1, 2, 3].filter(i => queued.has(i) || held.has(keys[`spell${i + 1}`]))
  queued.clear()
  const events = stepAdventure(run, snapshot.progress, input)
  renderer.addEffects(events, run.time)
  if ((run.phase === 'combat' || run.phase === 'intermission') && run.roomIndex === 0 && prefs.hints && (!prefs.moved || !prefs.cast)) {
    const moved = prefs.moved || run.player.moving
    const cast = prefs.cast || events.some(event => event.kind === 'cast')
    if (moved !== prefs.moved || cast !== prefs.cast) changePreferences(storage, prefs, { moved, cast })
  }
  syncScene()
  audio.play(events)
  const messages = events.filter(event => event.text).map(event => event.text)
  if (messages.length) notice = { text: messages.join(' · '), until: run.time + 2.4 }
  if (run.result) {
    finish()
    return false
  }
  const died = events.some(event => event.kind === 'death')
  if (died) {
    renderer.reset()
    clearInput()
    save()
    nextSaveTime = run.time + 10
    return false
  }
  if (run.time >= nextSaveTime || events.some(event => important.has(event.kind))) {
    save()
    nextSaveTime = run.time + 10
  }
}

const clock = fixedClock(simulate)

function frame(timestamp) {
  if (view === 'play' && !document.hidden && !returningFromHistory) {
    if (!backgroundPause && !management.open) clock.frame(timestamp)
    if (view === 'play') {
      renderer.draw(run)
      renderHud(run, snapshot.progress, saveMessage, notice && run.time < notice.until ? notice.text : '', prefs)
    }
  }
  requestAnimationFrame(frame)
}

function updatePanel() {
  renderPanel(panel, snapshot, run, shopCategory, waitingForKey, [panelMessage, saveMessage].filter(Boolean).join(' '))
}

function openPanel(id, message = '') {
  if (view !== 'play' || returningFromHistory) return
  clearInput()
  panel = id
  shopCategory = 'recovery'
  byId('panel-content').scrollTop = 0
  panelMessage = message
  waitingForKey = null
  updatePanel()
  if (!management.open) management.showModal()
  syncScene()
}

function remap(event) {
  if (event.code === 'Escape') return
  if (event.code === 'Tab') {
    waitingForKey = null
    panelMessage = '已取消改鍵。'
    updatePanel()
    return
  }
  event.preventDefault()
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!validKey(event.code)) {
    panelMessage = '請使用字母、數字、空白或標點鍵。Esc 與方向鍵為保留按鍵。'
  } else {
    const action = waitingForKey
    const conflict = Object.keys(DEFAULT_KEYS).find(id => id !== action && snapshot.progress.keys[id] === event.code)
    if (conflict) {
      panelMessage = `「${labelKey(event.code)}」已用於${ACTION_NAMES[conflict]}。`
    } else {
      snapshot.progress.keys[action] = event.code
      waitingForKey = null
      save()
      panelMessage = `已更新${ACTION_NAMES[action]}鍵。`
    }
  }
  updatePanel()
}

window.addEventListener('keydown', event => {
  if (view !== 'play' || document.hidden || returningFromHistory || settings.open) return
  if (management.open) {
    if (waitingForKey) remap(event)
    return
  }
  if (backgroundPause || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
  if (event.code === 'Escape') {
    if (!event.repeat) {
      event.preventDefault()
      openPanel('pause')
    }
    return
  }
  if (event.target instanceof HTMLButtonElement && event.code === 'Space' && !held.has('Space')) return
  const keys = snapshot.progress.keys
  const movement = Object.keys(arrows).some(action => keys[action] === event.code || arrows[action] === event.code)
  const slot = [0, 1, 2, 3].find(i => keys[`spell${i + 1}`] === event.code)
  const action = ['equipment', 'craft', 'save'].find(id => keys[id] === event.code)
  if (!movement && slot === undefined && !action) return
  event.preventDefault()
  if (movement) {
    input.destination = null
    held.add(event.code)
  }
  if (slot !== undefined) {
    held.add(event.code)
    if (!event.repeat) queued.add(slot)
  }
  if (action && !event.repeat) openPanel(action)
})
window.addEventListener('keyup', event => held.delete(event.code))
window.addEventListener('blur', clearInput)
window.addEventListener('storage', event => {
  if (event.key === PREFERENCES_KEY || event.key === null) {
    Object.assign(prefs, readPreferences(storage))
    if (settings.open) renderSettings()
    audio.settings()
  }
  if (event.key === SAVE_KEY || event.key === null) refreshMenu()
})
window.addEventListener('focus', refreshMenu)

canvas.addEventListener('pointerdown', event => {
  if (view !== 'play' || management.open || backgroundPause || event.button !== 0) return
  const rect = canvas.getBoundingClientRect()
  const point = {
    x: (event.clientX - rect.left) * WIDTH / rect.width,
    y: (event.clientY - rect.top) * HEIGHT / rect.height,
  }
  if (setDestination(run, input, point)) {
    renderer.addEffects([{ kind: 'destination', ...point, color: '#baf7cf' }], run.time)
  }
  canvas.focus({ preventScroll: true })
})
canvas.addEventListener('art-error', () => {
  const message = '無法載入地牢圖集，請重新整理頁面。'
  if (run) notice = { text: message, until: Infinity }
  else {
    menuMessage = message
    refreshMenu()
  }
})

function handlePanelAction(button) {
  const { command, stat, craft: recipe, buy, sell, resource, tier, bind, autoAdd, autoRemove, autoMove, dir } = button.dataset
  const p = run.player
  const { progress } = snapshot
  panelMessage = ''
  if (button.dataset.category) {
    shopCategory = button.dataset.category
    byId('panel-content').scrollTop = 0
    updatePanel()
    return
  }
  if (command === 'menu') {
    save()
    leaveForMenu(saveMessage)
    return
  }
  if (command === 'reset-keys') {
    progress.keys = { ...DEFAULT_KEYS }
    waitingForKey = null
    save()
    panelMessage = '已還原預設按鍵。'
  } else if (bind) {
    waitingForKey = bind
    panelMessage = `請按下新的${ACTION_NAMES[bind]}鍵。`
  } else if (autoAdd) {
    const auto = progress.autoAllocate
    if (!Object.hasOwn(STATS, autoAdd) || auto.order.includes(autoAdd)) return
    auto.order.push(autoAdd)
    save()
    panelMessage = `已將${STATS[autoAdd][0]}加入自動配點順序。`
  } else if (autoRemove) {
    const auto = progress.autoAllocate
    const idx = auto.order.indexOf(autoRemove)
    if (idx < 0) return
    auto.order.splice(idx, 1)
    if (!auto.order.length) {
      auto.enabled = false
      auto.index = 0
    } else {
      auto.index = Math.min(auto.index, auto.order.length - 1)
    }
    save()
    panelMessage = `已從自動配點移除${STATS[autoRemove][0]}。`
  } else if (autoMove) {
    const auto = progress.autoAllocate
    const idx = auto.order.indexOf(autoMove)
    const next = idx + Number(dir)
    if (idx < 0 || next < 0 || next >= auto.order.length) return
    const temp = auto.order[idx]
    auto.order[idx] = auto.order[next]
    auto.order[next] = temp
    auto.index = Math.max(0, Math.min(auto.index, auto.order.length - 1))
    save()
    panelMessage = `已調整${STATS[autoMove][0]}的自動配點順序。`
  } else {
    const changed = (stat && allocatePoint(p, stat)) || (recipe && craft(progress, p, recipe))
      || (buy && buyPassive(progress, buy)) || (sell && sellMaterial(progress, sell))
      || (resource && buyPotion(progress, p, resource, Number(tier)))
    if (!changed) return
    save()
    panelMessage = stat ? '已分配能力點。' : sell ? '已出售 1 份素材。' : '購買成功。'
    if (recipe) {
      if (p.spells[recipe] > 1) {
        panelMessage = `已強化${SPELLS[recipe].name}至 Lv.${p.spells[recipe]}。`
      } else {
        const slot = p.slots.indexOf(recipe)
        panelMessage = slot < 0 ? '合成成功，請到配裝頁選擇法術欄位。' : `合成成功，已配裝在第 ${slot + 1} 格。`
      }
    }
  }
  updatePanel()
}

document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button || button.disabled) return
  if (button.hasAttribute('data-settings')) {
    renderSettings()
    settings.showModal()
    return
  }
  if (button.id === 'reset-guide') {
    changePreferences(storage, prefs, { moved: false, cast: false, hints: true })
    renderSettings()
    return
  }
  if (button.id === 'new-game') begin('new')
  else if (button.id === 'continue-game') begin('continue')
  else if (button.id === 'return-menu') {
    if (writer.held) save(null)
    leaveForMenu(saveMessage)
  } else if (button.id === 'pause') openPanel('pause')
  else if (button.dataset.panel) openPanel(button.dataset.panel)
  else if (button.id === 'resume') {
    backgroundPause = false
    management.close()
  } else if (management.open && management.contains(button)) {
    handlePanelAction(button)
  } else if (button.dataset.cast !== undefined && view === 'play' && !backgroundPause && !management.open) {
    queued.add(Number(button.dataset.cast))
    canvas.focus({ preventScroll: true })
  }
})

management.addEventListener('cancel', event => {
  if (waitingForKey) {
    event.preventDefault()
    waitingForKey = null
    panelMessage = '已取消改鍵。'
    updatePanel()
  }
  if (backgroundPause) {
    event.preventDefault()
    panelMessage = '選擇「繼續冒險」恢復冒險。'
    updatePanel()
  }
})
management.addEventListener('close', () => {
  if (!management.open) waitingForKey = null
  syncScene()
})
management.addEventListener('change', event => {
  const target = event.target
  if (target.hasAttribute('data-auto-toggle')) {
    const auto = snapshot.progress.autoAllocate
    auto.enabled = target.checked && auto.order.length > 0
    save()
    panelMessage = auto.enabled ? '已開啟升級自動配點。' : '已關閉升級自動配點。'
    updatePanel()
    return
  }
  const { equip, index, passiveField } = target.dataset
  if (passiveField) {
    if (passiveField === 'id') {
      const id = target.value || null
      const spell = run.player.passive?.spell ?? Object.keys(run.player.spells).find(isAttackSpell) ?? 'bolt'
      equipPassive(snapshot.progress, run.player, id, spell)
    } else if (passiveField === 'spell' && run.player.passive) {
      equipPassive(snapshot.progress, run.player, run.player.passive.id, target.value)
    }
    save()
    panelMessage = '已更新配裝。'
    updatePanel()
    return
  }
  if (!equip) return
  const slots = run.player[equip]
  const value = target.value || null
  const from = value ? slots.indexOf(value) : -1
  if (from >= 0) slots[from] = slots[index]
  slots[index] = value
  save()
  panelMessage = '已更新配裝。'
  updatePanel()
})

overwrite.addEventListener('close', () => {
  if (!overwritePending) return
  overwritePending = false
  const confirm = overwrite.returnValue === 'confirm'
  overwrite.returnValue = ''
  if (!confirm || document.hidden || !writer.held && !snapshot.adventure) {
    writer.release()
    refreshMenu()
    return
  }
  start(newAdventure())
  save()
})

document.addEventListener('visibilitychange', () => {
  syncScene()
  if (view !== 'play') return
  clearInput()
  if (document.hidden) {
    backgroundPause = true
    if (!returningFromHistory) save()
  } else if (backgroundPause && !returningFromHistory) {
    if (settings.open) settings.close()
    openPanel('pause', '分頁曾切到背景。選擇「繼續冒險」恢復。')
  }
})
window.addEventListener('pagehide', () => {
  audio.scene(null)
  if (settings.open) settings.close()
  lifecycle++
  clearInput()
  if (view === 'play') {
    backgroundPause = true
    returningFromHistory = true
    save()
  }
  if (view === 'results' && writer.held) save(null)
  overwritePending = false
  if (overwrite.open) overwrite.close()
  writer.release()
})
window.addEventListener('pageshow', event => {
  if (!event.persisted) return
  if (view === 'play') begin('continue', true)
  else {
    refreshMenu()
    syncScene()
  }
})

syncScene()
initSlots()
refreshMenu()
requestAnimationFrame(frame)
if (history.state?.saramuAdventure && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
  begin('continue', true)
} else {
  markHistory(false)
}
