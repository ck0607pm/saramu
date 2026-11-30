import { activeRoom } from './map.js'
import { maxHp, maxMana, xpNeeded } from './player.js'
import { canCraft, ELEMENTS, PASSIVE_PRICE, PASSIVES, POTIONS, SPELLS, STATS } from './skills.js'
import { ACTION_NAMES } from './storage.js'

export const byId = id => document.getElementById(id)

function setText(id, text) {
  const node = byId(id)
  const value = String(text)
  if (node.textContent !== value) node.textContent = value
}

const keyLabels = {
  Space: '空白', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
}
export const labelKey = code => keyLabels[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ')
const number = value => Math.ceil(value)
const spellIds = Object.keys(SPELLS)
const icon = id => `<span class="pixel-icon spell-icon" aria-hidden="true" style="--icon:${spellIds.indexOf(id)}"></span>`

export function showScreen(view) {
  for (const id of ['menu', 'play', 'results']) byId(id).hidden = id !== view
}

export function renderMenu(snapshot, status) {
  const keys = snapshot.progress.keys
  const move = [keys.up, keys.left, keys.down, keys.right].map(labelKey)
  const cast = [keys.spell1, keys.spell2, keys.spell3, keys.spell4].map(labelKey)
  setText('menu-move-keys', move.join('') === 'WASD' ? 'WASD' : move.join(' / '))
  setText('menu-cast-keys', cast.join('') === '1234' ? '1–4' : cast.join(' / '))
  byId('continue-game').disabled = !snapshot.adventure
  setText('menu-best', `${snapshot.progress.best} / 10`)
  setText('menu-status', status ?? snapshot.error ?? '')
}

export function renderResults(run, progress, message) {
  setText('result-title', run.result === 'victory' ? '冒險勝利' : '冒險失敗')
  setText('result-room', run.result === 'victory' ? '已清除五間房的十場戰鬥。' : `倒在${activeRoom(run).name}的第 ${run.wave} 場戰鬥。`)
  setText('result-completed', `${run.completed} / 10`)
  setText('result-best', `${progress.best} / 10`)
  setText('result-status', message)
  byId('return-menu').focus()
}

function meter(id, value, max) {
  const node = byId(`${id}-bar`)
  if (node.max !== max) node.max = max
  if (node.value !== value) node.value = value
  setText(`${id}-text`, `${number(value)} / ${max}`)
}

function waveStatus(run) {
  if (run.safe) return '走近晶芽拾取素材 · 淺藍門返回'
  if (run.phase === 'intermission') return `第二波將在 ${run.delay.toFixed(1)} 秒後開始`
  if (run.phase === 'cleared') return run.grove.visited ? '走入紫色黑洞前往下一房' : '紫色黑洞前往下一房 · 綠門採集'
  return `剩餘敵人 ${run.enemies.length}`
}

export function renderHud(run, progress, message, notice) {
  const p = run.player
  setText('room-count', `房間 ${run.roomIndex + 1} / 5`)
  setText('room-name', activeRoom(run).name)
  setText('wave', `第 ${run.wave} / 10 場`)
  setText('wave-status', waveStatus(run))
  byId('egg-status').hidden = !run.egg || run.safe || run.phase === 'cleared'
  if (run.egg) setText('egg-status', run.egg.hits < 100 ? `守護蛋 ${100 - run.egg.hits} / 100` : '蛋已破裂')
  meter('hp', p.hp, maxHp(p))
  meter('mana', p.mana, maxMana(p))
  meter('shield', p.shield, maxHp(p))
  byId('shield-row').hidden = !p.decoy
  setText('level', `等級 ${p.level}`)
  setText('xp', `經驗 ${p.xp} / ${xpNeeded(p)}`)
  setText('points', p.points ? `${p.points} 點可分配` : '')
  setText('gold', `${progress.gold} 金幣`)
  setText('save-status', message)
  byId('notice').hidden = !notice
  setText('notice', notice ?? '')
  for (const button of byId('play').querySelectorAll('nav [data-panel]')) {
    const key = labelKey(progress.keys[button.dataset.panel])
    const label = button.querySelector('kbd')
    if (label.textContent !== key) label.textContent = key
  }
  for (const [i, slot] of [...byId('slots').children].entries()) {
    const id = p.slots[i] ?? ''
    const key = labelKey(progress.keys[`spell${i + 1}`])
    const timer = id === 'heal' ? p.healCooldown : p.attackCooldown
    if (slot.dataset.spell !== id || slot.dataset.key !== key) {
      slot.dataset.spell = id
      slot.dataset.key = key
      slot.innerHTML = `<kbd>${key}</kbd>${id ? icon(id) : '<span class="pixel-icon" style="visibility:hidden"></span>'}
        <span>${id ? SPELLS[id].name : '空欄'}</span><span class="cooldown" aria-hidden="true"></span>`
      slot.setAttribute('aria-label', `第 ${i + 1} 格 ${id ? SPELLS[id].name : '空欄'}，快捷鍵 ${key}`)
      slot.setAttribute('aria-disabled', String(!id))
    }
    const text = id && timer > 0 ? timer.toFixed(1) : ''
    const cooldown = slot.querySelector('.cooldown')
    if (cooldown.textContent !== text) cooldown.textContent = text
  }
}

const PANEL_TITLES = { pause: '冒險暫停', equipment: '法術與被動', craft: '元素合成', shop: '商店', keys: '按鍵設定', save: '自動存檔' }
const disabled = value => value ? ' disabled' : ''
const selected = value => value ? ' selected' : ''
const row = (left, right) => `<div class="panel-row"><div>${left}</div>${right}</div>`
const group = (title, rows) => `<h3 class="panel-heading">${title}</h3><div class="panel-list">${rows.join('')}</div>`

function panelBody(panel, snapshot, run, waiting) {
  const p = run.player
  const { progress, savedAt } = snapshot

  if (panel === 'pause') {
    const statRows = Object.entries(STATS).map(([id, [name, detail]]) => row(`<strong>${name} ${p.stats[id]}</strong><small>${detail}</small>`,
      `<button data-stat="${id}" aria-label="增加${name}"${disabled(!p.points)}>加點</button>`))
    return `<p class="panel-copy">等級 ${p.level} · 可分配 ${p.points} 點</p>
      <div class="panel-list">${statRows.join('')}</div><div class="panel-footer"><button data-command="menu">儲存並返回主選單</button></div>`
  }
  if (panel === 'equipment') {
    const select = (type, values, ids, definitions) => values.map((value, i) => {
      const options = ids.map(id => `<option value="${id}"${selected(value === id)}>${definitions[id].name}${id === 'heal' ? ` Lv.${p.spells.heal}` : ''}</option>`)
      return row(`<label for="${type}-${i}">第 ${i + 1} 格</label>`,
        `<select id="${type}-${i}" data-equip="${type}" data-index="${i}"><option value=""${selected(!value)}>空欄</option>${options.join('')}</select>`)
    })
    return group('四格法術快捷欄', select('slots', p.slots, Object.keys(p.spells), SPELLS))
      + group('三格被動術式', select('passives', p.passives, progress.passives, PASSIVES))
      + (!progress.passives.length ? '<p class="panel-copy">在商店永久解鎖被動後即可配裝。</p>' : '')
  }
  if (panel === 'craft') {
    const materials = Object.entries(ELEMENTS).map(([id, def]) => `${def.name} ${progress.materials[id]}`).join(' · ')
    const recipes = Object.entries(SPELLS).map(([id, spell]) => {
      const ingredients = Object.entries(spell.recipe).map(([key, qty]) => `${ELEMENTS[key].name} ×${qty}`).join(' ＋ ')
      const owned = id !== 'heal' && p.spells[id]
      const effect = id === 'heal' ? `回復 ${24 + 8 * Math.max(0, (p.spells.heal ?? 1) - 1)} 點。再合成增加 8 點。` : `傷害 ${spell.damage}。 ${spell.detail}`
      return row(`${icon(id)} <strong>${spell.name}</strong><small>${ingredients} · 魔力 ${spell.mana} · 冷卻 ${spell.cooldown} 秒</small><small>${effect}</small>`,
        `<button data-craft="${id}" aria-label="合成${spell.name}"${disabled(!canCraft(progress, p, id))}>${owned ? '已持有' : id === 'heal' && p.spells.heal ? '強化' : '合成'}</button>`)
    })
    return `<p class="panel-copy">素材　${materials}</p><div class="panel-list">${recipes.join('')}</div>`
  }
  if (panel === 'shop') {
    const sell = Object.entries(ELEMENTS).map(([id, def]) => row(`${def.name} × ${progress.materials[id]}`,
      `<button data-sell="${id}" aria-label="出售 1 份${def.name}"${disabled(!progress.materials[id])}>出售 +1</button>`))
    const potions = ['hp', 'mana'].map(resource => {
      const name = resource === 'hp' ? '生命' : '魔力'
      const buttons = POTIONS.map(([fraction, price], tier) => `<button data-resource="${resource}" data-tier="${tier}"
        aria-label="購買 ${fraction * 100}% ${name}恢復品，${price} 金幣"${disabled(progress.gold < price)}>${fraction * 100}% / ${price}</button>`)
      return row(name, `<div class="panel-actions">${buttons.join('')}</div>`)
    })
    const passives = Object.entries(PASSIVES).map(([id, def]) => row(`<strong>${def.name}</strong><small>${def.detail}</small>`,
      `<button data-buy="${id}" aria-label="購買${def.name}"${disabled(progress.passives.includes(id) || progress.gold < PASSIVE_PRICE)}>${progress.passives.includes(id) ? '已解鎖' : PASSIVE_PRICE}</button>`))
    return `<p class="panel-copy">持有 ${progress.gold} 金幣</p>`
      + group('即時恢復品（回復比例 / 金幣）', potions)
      + group('素材交易（每份 1 金幣）', sell)
      + group('永久被動術式（每項 1000 金幣）', passives)
  }
  if (panel === 'keys') {
    const rows = Object.entries(ACTION_NAMES).map(([id, name]) => row(name,
      `<button data-bind="${id}" aria-label="設定${name}鍵，目前 ${labelKey(progress.keys[id])}">${waiting === id ? '按下新鍵' : labelKey(progress.keys[id])}</button>`))
    return '<p class="panel-copy">Esc 與方向鍵為保留按鍵。選擇一個動作即可改鍵。</p>'
      + `<div class="panel-list">${rows.join('')}</div><button data-command="reset-keys">還原預設按鍵</button>`
  }
  return `<p class="panel-copy">冒險每 10 秒自動保存，清波、換房、購物及離開時也會更新快照。</p>
    <div class="panel-list">${row('最近保存', savedAt === null ? '尚未成功保存' : new Date(savedAt).toLocaleString('zh-TW'))}
    ${row('最高完成場數', `${progress.best} / 10`)}</div>
    <button data-command="menu">儲存並返回主選單</button>`
}

export function renderPanel(panel, snapshot, run, waiting, message) {
  setText('panel-title', PANEL_TITLES[panel])
  for (const button of byId('panel-nav').querySelectorAll('button')) {
    if (button.dataset.panel === panel) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  const content = byId('panel-content')
  const focused = document.activeElement
  const previous = content.contains(focused) ? [...content.querySelectorAll('button, select')].indexOf(focused) : -1
  content.innerHTML = panelBody(panel, snapshot, run, waiting)
  if (previous !== -1 && byId('management').open) {
    const restored = content.querySelectorAll('button, select')[previous]
    if (restored && !restored.disabled) restored.focus({ preventScroll: true })
    else byId('panel-nav').querySelector('[aria-current]').focus({ preventScroll: true })
  }
  setText('panel-status', message)
}

export function initSlots() {
  for (let i = 0; i < 4; i++) {
    const button = document.createElement('button')
    button.className = 'spell-slot'
    button.dataset.cast = i
    byId('slots').append(button)
  }
}
