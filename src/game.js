import { fixedClock, newAdventure, setDestination, stepAdventure, STEP } from './gameState.js'
import { HEIGHT, WIDTH } from './map.js'
import { allocatePoint, buyPotion } from './player.js'
import { createRenderer } from './render.js'
import { buyPassive, craft, sellMaterial } from './skills.js'
import { ACTION_NAMES, createWriter, DEFAULT_KEYS, readSave, SAVE_KEY, validKey, writeSave } from './storage.js'
import { byId, initSlots, labelKey, renderHud, renderMenu, renderPanel, renderResults, showScreen } from './ui.js'

const canvas = byId('dungeon')
const management = byId('management')
const overwrite = byId('overwrite')
const storage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
}
const writer = createWriter(navigator.locks)
const renderer = createRenderer(canvas)
const arrows = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const held = new Set()
const queued = new Set()
const input = { dx: 0, dy: 0, destination: null, slots: [] }
const important = new Set(['kill', 'wave', 'clear', 'reward', 'room', 'gather', 'egg', 'revive'])

let snapshot = readSave(storage)
let run = null
let view = 'menu'
let panel = 'pause'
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

function clearInput() {
  held.clear()
  queued.clear()
  input.destination = null
  clock.reset()
}

function resize() {
  const available = Math.min(byId('play').parentElement.clientWidth - (innerWidth <= 780 ? 24 : 40), 3 * WIDTH + 2)
  const scale = Math.floor(Math.min((available - 2) / WIDTH, (innerHeight - 166) / HEIGHT))
  byId('play').style.setProperty('--field-width', `${scale >= 1 ? WIDTH * scale + 2 : Math.min(available, WIDTH + 2)}px`)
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
  resize()
  renderHud(run, snapshot.progress, saveMessage, '')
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
  const messages = events.filter(event => event.text).map(event => event.text)
  if (messages.length) notice = { text: messages.join(' · '), until: run.time + 2.4 }
  if (run.result) {
    finish()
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
      renderHud(run, snapshot.progress, saveMessage, notice && run.time < notice.until ? notice.text : '')
    }
  }
  requestAnimationFrame(frame)
}

function updatePanel() {
  renderPanel(panel, snapshot, run, waitingForKey, [panelMessage, saveMessage].filter(Boolean).join(' '))
}

function openPanel(id, message = '') {
  if (view !== 'play' || returningFromHistory) return
  clearInput()
  panel = id
  panelMessage = message
  waitingForKey = null
  updatePanel()
  if (!management.open) management.showModal()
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
  if (view !== 'play' || document.hidden || returningFromHistory) return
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
window.addEventListener('resize', resize)
window.addEventListener('storage', event => {
  if (event.key === SAVE_KEY || event.key === null) refreshMenu()
})
window.addEventListener('focus', refreshMenu)

canvas.addEventListener('pointerdown', event => {
  if (view !== 'play' || management.open || backgroundPause || event.button !== 0) return
  const rect = canvas.getBoundingClientRect()
  setDestination(run, input, {
    x: (event.clientX - rect.left) * WIDTH / rect.width,
    y: (event.clientY - rect.top) * HEIGHT / rect.height,
  })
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
  const { command, stat, craft: recipe, buy, sell, resource, tier, bind } = button.dataset
  const p = run.player
  const { progress } = snapshot
  panelMessage = ''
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
  } else {
    const changed = (stat && allocatePoint(p, stat)) || (recipe && craft(progress, p, recipe))
      || (buy && buyPassive(progress, buy)) || (sell && sellMaterial(progress, sell))
      || (resource && buyPotion(progress, p, resource, Number(tier)))
    if (!changed) return
    save()
    panelMessage = stat ? '已分配能力點。' : recipe ? '合成成功。' : sell ? '已出售 1 份素材。' : '購買成功。'
  }
  updatePanel()
}

document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button || button.disabled) return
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
})
management.addEventListener('change', event => {
  const { equip, index } = event.target.dataset
  if (!equip) return
  const slots = run.player[equip]
  const value = event.target.value || null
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
  if (view !== 'play') return
  clearInput()
  if (document.hidden) {
    backgroundPause = true
    if (!returningFromHistory) save()
  } else if (backgroundPause && !returningFromHistory) {
    openPanel('pause', '分頁曾切到背景。選擇「繼續冒險」恢復。')
  }
})
window.addEventListener('pagehide', () => {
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
  else refreshMenu()
})

initSlots()
refreshMenu()
requestAnimationFrame(frame)
if (history.state?.saramuAdventure && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
  begin('continue', true)
} else {
  markHistory(false)
}
