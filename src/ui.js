import { manaCost } from './combat.js'
import { activeRoom, EXIT, HEIGHT, HUB_PORTAL, WIDTH } from './map.js'
import { maxHp, maxMana, previewPotion, xpNeeded } from './player.js'
import { canCraft, canCraftFusion, ELEMENTS, FUSION_RECIPE_PRICE, FUSIONS, isAttackSpell, PASSIVE_PRICE, PASSIVES, POTIONS, spellDamage, SPELLS, STATS } from './skills.js'
import { ACTION_NAMES } from './storage.js'

export const byId = id => document.getElementById(id)

function setText(id, text) {
  const node = byId(id)
  const value = String(text)
  if (node.textContent !== value) node.textContent = value
}

function setHidden(id, hidden) {
  const node = byId(id)
  if (node.hidden !== hidden) node.hidden = hidden
}

const keyLabels = {
  Space: '空白', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
}
export const labelKey = code => keyLabels[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ')
const number = value => Math.ceil(value)
const spellIds = Object.keys(SPELLS)
const slotStatus = { empty: '', low: '魔力不足', ready: '就緒' }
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
  const broken = run.ending === 'broken'
  setText('result-title', broken ? '蛋破裂結局' : '守護結局')
  setText('result-room', `冒險勝利 · 已完成全部 10 場戰鬥（${broken ? '守塔蛋已破裂' : '守塔蛋存活'}）`)
  byId('results').dataset.outcome = run.result
  const materials = Object.entries(ELEMENTS).filter(([id]) => progress.materials[id] > 0)
  setText('result-materials', materials.map(([id, element]) => `${element.name} ×${progress.materials[id]}`).join('、') || '尚無素材')
  setText('result-passives', progress.passives.map(id => PASSIVES[id].name).join('、') || '尚未解鎖')
  setText('result-recipes', progress.recipes?.length ? progress.recipes.join('、') : '尚未解鎖')
  setText('result-completed', `${run.completed} / 10`)
  setText('result-best', `${progress.best} / 10`)
  setText('result-gold', `${progress.gold} 金幣`)
  setText('result-status', message)
  byId('return-menu').focus()
}

function meter(id, value, max) {
  const node = byId(`${id}-bar`)
  if (node.max !== max) node.max = max
  if (node.value !== value) node.value = value
  setText(`${id}-text`, `${number(value)} / ${max}`)
}

function placeExitLabel(point) {
  const label = byId('exit-label')
  const left = `${point.x / WIDTH * 100}%`
  const top = `${(point.y + 15) / HEIGHT * 100}%`
  if (label.style.left !== left) label.style.left = left
  if (label.style.top !== top) label.style.top = top
}

function waveStatus(run) {
  if (run.phase === 'hub') return '穿過右側黑洞開始冒險'
  if (run.phase === 'intermission') return `第二波將在 ${run.delay.toFixed(1)} 秒後開始`
  if (run.phase === 'cleared') return '拾取房內晶芽 · 右側紫門前往下一房'
  return `剩餘敵人 ${run.enemies.length}`
}

export function renderHud(run, progress, message, notice, prefs) {
  const p = run.player
  const inHub = run.phase === 'hub'
  setText('room-count', inHub ? '整備空間' : `房間 ${run.roomIndex + 1} / 5`)
  setText('room-name', inHub ? '初始地圖' : activeRoom(run).name)
  setText('wave', inHub ? '準備階段' : `第 ${run.wave} / 10 場`)
  setText('wave-status', waveStatus(run))
  const hints = []
  if (prefs.hints && (!prefs.moved || !prefs.cast) && (run.phase === 'combat' || run.phase === 'intermission') && run.roomIndex === 0) {
    const keys = progress.keys
    if (!prefs.moved) hints.push(`${[keys.up, keys.left, keys.down, keys.right].map(labelKey).join(' / ')} 或點地移動`)
    const slot = p.slots.findIndex(Boolean)
    if (!prefs.cast && slot >= 0) hints.push(`面向敵人，按住 ${labelKey(keys['spell' + (slot + 1)])} 或點法術施放`)
  }
  setText('battle-guide', hints.join('　·　'))
  setHidden('battle-guide', !hints.length)
  const showExit = inHub || run.phase === 'cleared'
  setHidden('exit-label', !showExit)
  if (showExit) {
    setText('exit-label', inHub ? '開始冒險' : '前往下一房')
    placeExitLabel(inHub ? HUB_PORTAL : EXIT)
  }
  setHidden('egg-status', !run.egg)
  if (run.egg) {
    const remaining = 100 - run.egg.hits
    const state = remaining === 0 ? '蛋已破裂' : run.phase === 'cleared' ? '守塔成功' : '守護蛋'
    setText('egg-text', `${state}　${remaining} / 100`)
    const egg = byId('egg-health')
    if (egg.value !== remaining) egg.value = remaining
  }
  meter('hp', p.hp, maxHp(p))
  meter('mana', p.mana, maxMana(p))
  meter('shield', p.shield, maxHp(p))
  const shieldRow = byId('shield-row')
  const shieldInactive = String(!p.decoy)
  if (shieldRow.dataset.inactive !== shieldInactive) {
    shieldRow.dataset.inactive = shieldInactive
    shieldRow.setAttribute('aria-hidden', shieldInactive)
  }
  setText('level', `等級 ${p.level}`)
  setText('xp', `經驗 ${p.xp} / ${xpNeeded(p)}`)
  setText('points', p.points ? `${p.points} 點可分配` : '')
  setText('gold', `${progress.gold} 金幣`)
  setText('save-status', message)
  setHidden('notice', !notice)
  setText('notice', notice ?? '')
  for (const button of byId('play').querySelectorAll('nav [data-panel]')) {
    const label = button.querySelector('kbd')
    if (!label) continue
    const key = labelKey(progress.keys[button.dataset.panel])
    if (label.textContent !== key) label.textContent = key
  }
  for (const [i, slot] of [...byId('slots').children].entries()) {
    const id = p.slots[i] ?? ''
    const key = labelKey(progress.keys[`spell${i + 1}`])
    const level = id ? p.spells[id] : 0
    const levelKey = String(level)
    const bindingChanged = slot.dataset.spell !== id || slot.dataset.key !== key || slot.dataset.level !== levelKey
    if (bindingChanged) {
      slot.dataset.spell = id
      slot.dataset.key = key
      slot.dataset.level = levelKey
      slot.innerHTML = `<kbd>${key}</kbd>${id ? icon(id) : '<span class="pixel-icon" style="visibility:hidden"></span>'}${level > 1 ? `<span class="slot-level">Lv.${level}</span>` : ''}<span class="slot-name">${id ? SPELLS[id].name : '空欄'}</span><span class="slot-footer"><span class="slot-state"></span><progress class="cooldown-bar" max="1" value="0" aria-hidden="true"></progress></span>`
    }
    const timer = id === 'heal' ? p.healCooldown : p.attackCooldown
    const maxTimer = id === 'heal' ? p.healCooldownMax : p.attackCooldownMax
    const state = !id ? 'empty' : timer > 0 ? 'cooldown' : p.mana < manaCost(p, id) ? 'low' : 'ready'
    const ratio = state === 'cooldown' ? Math.max(0, Math.min(1, timer / (maxTimer || SPELLS[id].cooldown))) : 0
    const rounded = Math.round(ratio * 1000) / 1000
    const statusText = state === 'cooldown' ? '' : slotStatus[state]
    if (bindingChanged || slot.dataset.state !== state) {
      slot.dataset.state = state
      slot.setAttribute('aria-disabled', String(state !== 'ready'))
      const description = state === 'cooldown' ? '冷卻中' : statusText
      slot.setAttribute('aria-label', [`第 ${i + 1} 格 ${id ? SPELLS[id].name : '空欄'}`, `快捷鍵 ${key}`, description].filter(Boolean).join('，'))
    }
    const footer = slot.lastElementChild
    const statusNode = footer.firstElementChild
    const bar = footer.lastElementChild
    if (statusNode.textContent !== statusText) statusNode.textContent = statusText
    if (bar.value !== rounded) bar.value = rounded
  }
}

const PANEL_TITLES = { pause: '系統 · 能力', equipment: '系統 · 配裝', craft: '系統 · 元素合成', shop: '系統 · 商店', keys: '系統 · 按鍵設定', guide: '系統 · 新手說明', save: '系統 · 自動存檔' }
const disabled = value => value ? ' disabled' : ''
const selected = value => value ? ' selected' : ''
const row = (left, right) => `<div class="panel-row"><div>${left}</div>${right}</div>`
const group = (title, rows) => `<h3 class="panel-heading">${title}</h3><div class="panel-list">${rows.join('')}</div>`

const amount = value => Number(value.toFixed(2))
const coin = '<span class="pixel-icon coin" aria-hidden="true"></span>'

function shopItems(category, progress, player) {
  let items
  if (category === 'materials') {
    const materialIcons = { metal: 'blade', water: 'water', fire: 'fireball', wood: 'thorn', earth: 'stone' }
    items = Object.entries(ELEMENTS).map(([id, def]) => row(
      `${icon(materialIcons[id])} <strong>${def.name}素材</strong><small>持有 ${progress.materials[id]} 份 · 每份 1 金幣</small>`,
      `<button data-sell="${id}" aria-label="出售 1 份${def.name}"${disabled(!progress.materials[id])}>出售 +1</button>`))
  } else if (category === 'passives') {
    items = Object.entries(PASSIVES).map(([id, def]) => {
      const owned = progress.passives.includes(id)
      const unlocked = def.check(progress)
      return row(`<span class="pixel-icon rune" aria-hidden="true"></span> <strong>${def.name}</strong><small>${def.detail}．條件：${def.condition}</small>`,
        `<div class="shop-action"><button data-buy="${id}" aria-label="購買${def.name}"${disabled(owned || progress.gold < PASSIVE_PRICE || !unlocked)}>${owned ? '已解鎖' : unlocked ? '解鎖' : '條件未達成'}</button><small>${PASSIVE_PRICE} 金幣</small></div>`)
    })
  } else if (category === 'fusions') {
    items = FUSIONS.map(fusion => {
      const owned = progress.recipes.includes(fusion.id)
      return row(`<strong>${fusion.name}</strong><small>${fusion.effect}需要成分：${fusion.ingredients.map(id => SPELLS[id]?.name ?? id).join('、')}</small>`,
        `<div class="shop-action"><button data-fusion-buy="${fusion.id}" aria-label="購買${fusion.name}配方"${disabled(owned || progress.gold < FUSION_RECIPE_PRICE)}>${owned ? '已解鎖' : '購買配方'}</button><small>${FUSION_RECIPE_PRICE} 金幣</small></div>`)
    })
  } else if (category === 'spells') {
    const baseSpells = Object.entries(SPELLS).filter(([, spell]) => !spell.fusion).map(([id, spell]) => {
      const ingredients = Object.entries(spell.recipe).map(([element, count]) => `${ELEMENTS[element].name} ×${count}`).join(' ＋ ')
      return row(`<strong>${spell.name}</strong><small>${spell.detail}配方：${ingredients} · 魔力 ${spell.mana} · 冷卻 ${spell.cooldown} 秒</small>`,
        `<span class="shop-action"><small>合成頁素材合成</small></span>`)
    })
    const fusions = FUSIONS.map(fusion => {
      const owned = progress.recipes.includes(fusion.id)
      return row(`<strong>${fusion.name}</strong><small>融合配方：${fusion.ingredients.map(id => SPELLS[id]?.name ?? id).join('、')}</small>`,
        `<div class="shop-action"><button data-fusion-buy="${fusion.id}" aria-label="購買${fusion.name}配方"${disabled(owned || progress.gold < FUSION_RECIPE_PRICE)}>${owned ? '已解鎖' : '購買配方'}</button><small>${FUSION_RECIPE_PRICE} 金幣</small></div>`)
    })
    items = [...baseSpells, ...fusions]
  } else {
    items = ['hp', 'mana'].flatMap(resource => POTIONS.map(([fraction], tier) => {
      const name = resource === 'hp' ? '生命' : '魔力'
      const { max, after, shieldAfter, full, affordable, price } = previewPotion(progress, player, resource, tier)
      const preview = (label, before, end) => `<small>${label} ${amount(before)}／${max} → ${amount(end)}／${max} · 回復 ${amount(end - before)}</small>`
      const shield = resource === 'hp' && player.decoy ? preview('替身護盾', player.shield, shieldAfter) : ''
      const reason = [full && '恢復已滿', !affordable && '金幣不足'].filter(Boolean).join(' · ')
      return row(`<span class="potion ${resource}" aria-hidden="true"></span> <strong>${name}藥水 ${fraction * 100}%</strong>${preview(name, player[resource], after)}${shield}`,
        `<div class="shop-action"><button data-resource="${resource}" data-tier="${tier}" aria-label="購買 ${fraction * 100}% ${name}恢復品，${price} 金幣"${disabled(full || !affordable)}>${coin} ${price} 金幣</button><small>${reason}</small></div>`)
    }))
  }
  return `<div class="panel-list">${items.join('')}</div>`
}

function panelBody(panel, snapshot, run, category, waiting) {
  const p = run.player
  const { progress, savedAt } = snapshot

  if (panel === 'pause') {
    const statRows = Object.entries(STATS).map(([id, [name, detail]]) => row(`<strong>${name} ${p.stats[id]}</strong><small>${detail}</small>`,
      `<button data-stat="${id}" aria-label="增加${name}"${disabled(!p.points)}>加點</button>`))
    const auto = progress.autoAllocate
    const items = auto.order.map((id, i) => `<div class="auto-item">
      <span>${i + 1}. ${STATS[id][0]}${auto.enabled && i === auto.index ? '<span class="auto-badge">下次</span>' : ''}</span>
      <div class="auto-actions">
        <button data-auto-move="${id}" data-dir="-1" aria-label="上移${STATS[id][0]}"${disabled(i === 0)}>↑</button>
        <button data-auto-move="${id}" data-dir="1" aria-label="下移${STATS[id][0]}"${disabled(i === auto.order.length - 1)}>↓</button>
        <button data-auto-remove="${id}" aria-label="移除${STATS[id][0]}">移除</button>
      </div>
    </div>`).join('')
    const pool = Object.keys(STATS).filter(id => !auto.order.includes(id))
      .map(id => `<button data-auto-add="${id}">＋ ${STATS[id][0]}</button>`).join('')
    const autoSection = `<h3 class="panel-heading">自動配點</h3>
      <div class="auto-box">
        <label class="auto-toggle"><input type="checkbox" data-auto-toggle${auto.enabled ? ' checked' : ''}${disabled(!auto.order.length)}> 升級時自動配點</label>
        ${!auto.order.length ? '<small>請先從下方加入至少 1 項能力。</small>' : ''}
        ${items ? `<div class="auto-list">${items}</div>` : ''}
        ${pool ? `<div class="auto-pool">${pool}</div>` : ''}
      </div>`
    return `<p class="panel-copy">等級 ${p.level} · 可分配 ${p.points} 點</p>
      <div class="panel-list">${statRows.join('')}</div>${autoSection}<div class="panel-footer"><button data-command="menu">儲存並返回主選單</button></div>`
  }
  if (panel === 'equipment') {
    const learned = Object.keys(p.spells)
    const slotRows = p.slots.map((value, i) => {
      const options = learned.map(id => `<option value="${id}"${selected(value === id)}>${SPELLS[id].name} Lv.${p.spells[id]}</option>`)
      return row(`<label for="slots-${i}">第 ${i + 1} 格</label>`,
        `<select id="slots-${i}" data-equip="slots" data-index="${i}"><option value=""${selected(!value)}>空欄</option>${options.join('')}</select>`)
    })
    const passiveId = p.passive?.id ?? ''
    const passiveOptions = progress.passives.map(id => `<option value="${id}"${selected(passiveId === id)}>${PASSIVES[id].name}</option>`).join('')
    const passiveRows = [
      row('<label for="passive-id">被動效果</label>',
        `<select id="passive-id" data-passive-field="id"><option value=""${selected(!passiveId)}>未裝備</option>${passiveOptions}</select>`),
    ]
    const passiveNote = p.passive
      ? `<p class="panel-copy">${PASSIVES[p.passive.id].name}：${PASSIVES[p.passive.id].detail}（影響全部法術）</p>`
      : !progress.passives.length
        ? '<p class="panel-copy">在商店達成條件並購買七宗罪／七美德後，即可裝備；效果影響全部法術。</p>'
        : '<p class="panel-copy">選擇已解鎖的七宗罪／七美德；效果影響全部法術。</p>'
    return group('四格法術快捷欄', slotRows)
      + group('七宗罪／七美德（影響全部法術）', passiveRows)
      + passiveNote
  }
  if (panel === 'craft') {
    const materials = Object.entries(ELEMENTS).map(([id, def]) => `${def.name} ${progress.materials[id]}`).join(' · ')
    const recipes = Object.entries(SPELLS).filter(([, spell]) => !spell.fusion).map(([id, spell]) => {
      const level = p.spells[id] ?? 0
      const ingredients = Object.entries(spell.recipe).map(([key, qty]) => `${ELEMENTS[key].name} ×${qty}`).join(' ＋ ')
      const badge = level > 0 ? `<span class="level-badge">Lv.${level}</span>` : ''
      const effect = isAttackSpell(id)
        ? `傷害 ${amount(spellDamage(id, level || 1))}${level > 0 ? `（下一級 ${amount(spellDamage(id, level + 1))}）` : ''}。${spell.detail}`
        : `回復 ${(spell.healing ?? 24) + 8 * Math.max(0, (level || 1) - 1)} 點。每次強化增加 8 點。`
      const action = level ? '強化' : '合成'
      return row(`${icon(id)} <strong>${spell.name}</strong>${badge}<small>${ingredients} · 魔力 ${spell.mana} · 冷卻 ${spell.cooldown} 秒</small><small>${effect}</small>`,
        `<button data-craft="${id}" aria-label="${action}${spell.name}"${disabled(!canCraft(progress, p, id))}>${action}</button>`)
    })
    const fusionRecipes = FUSIONS.filter(fusion => progress.recipes.includes(fusion.id)).map(fusion => {
      const level = p.spells[fusion.id] ?? 0
      const ingredients = fusion.ingredients.map(id => SPELLS[id]?.name ?? id).join('、')
      return row(`<strong>${fusion.name}</strong>${level ? `<span class="level-badge">Lv.${level}</span>` : ''}<small>${fusion.effect}成分：${ingredients}</small>`,
        `<button data-fusion-craft="${fusion.id}" aria-label="${level ? '強化' : '融合'}${fusion.name}"${disabled(!canCraftFusion(progress, p, fusion.id))}>${level ? '強化融合' : '融合'}</button>`)
    })
    const fusionSection = fusionRecipes.length
      ? `<h3 class="panel-heading">融合魔法</h3><div class="panel-list">${fusionRecipes.join('')}</div>`
      : '<h3 class="panel-heading">融合魔法</h3><p class="panel-copy">尚未解鎖融合配方。</p>'
    return `<p class="panel-copy">素材　${materials}</p><div class="panel-list">${recipes.join('')}</div>${fusionSection}`
  }
  if (panel === 'shop') return shopItems(category, progress, p)
  if (panel === 'keys') {
    const rows = Object.entries(ACTION_NAMES).map(([id, name]) => row(name,
      `<button data-bind="${id}" aria-label="設定${name}鍵，目前 ${labelKey(progress.keys[id])}">${waiting === id ? '按下新鍵' : labelKey(progress.keys[id])}</button>`))
    return '<p class="panel-copy">Esc 與方向鍵為保留按鍵。選擇一個動作即可改鍵。</p>'
      + `<div class="panel-list">${rows.join('')}</div><button data-command="reset-keys">還原預設按鍵</button>`
  }
  if (panel === 'guide') {
    const keys = progress.keys
    const move = [keys.up, keys.left, keys.down, keys.right].map(labelKey).join(' / ')
    const cast = [keys.spell1, keys.spell2, keys.spell3, keys.spell4].map(labelKey).join(' / ')
    return `<section class="guide-section">
      <h3>移動與施法</h3>
      <ul>
        <li>使用 <kbd>${move}</kbd>、方向鍵，或直接點擊地面移動。</li>
        <li>面向目標後按下 <kbd>${cast}</kbd>（或點擊下方快捷欄）施放法術；按住可連續施放。</li>
        <li>攻擊法術共用攻擊冷卻，療癒術擁有獨立冷卻，冷卻期間欄位下方會顯示金色進度條。</li>
        <li>隨時按 <kbd>Esc</kbd> 開啟系統選單；開啟期間戰鬥會自動暫停。</li>
      </ul>
    </section>
    <section class="guide-section">
      <h3>初始地圖與整備</h3>
      <ul>
        <li>每次開始新冒險或戰敗回歸時，都會先回到安全的初始地圖。</li>
        <li>可在系統選單中合成或強化法術、購買藥水、七宗罪／七美德與融合配方、調整快捷欄與被動，並設定升級自動配點。</li>
        <li>準備完成後，走入右側黑洞即可正式進入五房十場的冒險。</li>
      </ul>
    </section>
    <section class="guide-section">
      <h3>戰鬥流程與守塔</h3>
      <ul>
        <li>冒險共有 5 個房間、合計 10 場戰鬥（每房 2 波敵人）；四種一般房型隨機洗牌。</li>
        <li>清空前四間房後，房內會直接出現 3 顆一次性元素晶芽，走近即可拾取素材；接著從右側紫門前往下一房。</li>
        <li>守塔房會隨機插入第 2、3 或 4 間，請在迎戰敵人的同時保護中央可承受 100 次命中的守護蛋。守住蛋可獲得替身與護盾並達成守護結局；若蛋破裂仍完成十場，則會進入蛋破裂結局。</li>
      </ul>
    </section>
    <section class="guide-section">
      <h3>死亡回歸與存檔</h3>
      <ul>
        <li>生命歸零時不會進入失敗畫面，而是立即回歸初始地圖重新整備。</li>
        <li>金幣、元素素材、已購買的七宗罪／七美德、融合配方、自動配點設定、按鍵與最高紀錄會跨冒險保留；只有角色、法術與配裝會在新局重置。</li>
        <li>進度會每 10 秒自動保存，並於進入戰鬥、清波、換房、拾取、購物、改鍵、死亡回歸及切到背景時立即寫入。</li>
      </ul>
    </section>`
  }
  return `<p class="panel-copy">冒險每 10 秒自動保存，於初始地圖進入戰鬥、清波、換房、拾取、購物、改鍵、死亡回歸及切到背景皆會保存。</p>
    <div class="panel-list">${row('最近保存', savedAt === null ? '尚未成功保存' : new Date(savedAt).toLocaleString('zh-TW'))}
    ${row('最高完成場數', `${progress.best} / 10`)}</div>
    <button data-command="menu">儲存並返回主選單</button>`
}

export function renderPanel(panel, snapshot, run, category, waiting, message) {
  setText('panel-title', PANEL_TITLES[panel])
  for (const button of byId('panel-nav').querySelectorAll('button')) {
    if (button.dataset.panel === panel) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  const content = byId('panel-content')
  setHidden('shop-header', panel !== 'shop')
  if (panel === 'shop') {
    const p = run.player
    const shield = p.decoy ? ` · 替身護盾 ${amount(p.shield)}／${maxHp(p)}` : ''
    setText('shop-balance', `生命 ${amount(p.hp)}／${maxHp(p)} · 魔力 ${amount(p.mana)}／${maxMana(p)}${shield} · 持有 ${snapshot.progress.gold} 金幣`)
    for (const button of byId('shop-header').querySelectorAll('[data-category]')) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category))
    }
  }
  const scrollTop = content.scrollTop
  const focused = document.activeElement
  const previous = content.contains(focused) ? [...content.querySelectorAll('button, select, input')].indexOf(focused) : -1
  content.innerHTML = panelBody(panel, snapshot, run, category, waiting)
  if (previous !== -1 && byId('management').open) {
    const restored = content.querySelectorAll('button, select, input')[previous]
    if (restored && !restored.disabled) restored.focus({ preventScroll: true })
    else byId('panel-nav').querySelector('[aria-current]').focus({ preventScroll: true })
  }
  content.scrollTop = scrollTop
  setText('panel-status', message)
}

export function initSlots() {
  placeExitLabel(EXIT)
  for (let i = 0; i < 4; i++) {
    const button = document.createElement('button')
    button.className = 'spell-slot'
    button.dataset.cast = i
    byId('slots').append(button)
  }
}
