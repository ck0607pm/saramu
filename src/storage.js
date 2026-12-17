import { ELEMENTS, FUSIONS, isAttackSpell, PASSIVES, SPELLS, STATS } from './skills.js'
import { ENTRANCE, HEIGHT, NORMAL_ROOMS, ROOMS, WIDTH } from './map.js'
import { ENEMY_TYPES } from './enemies.js'

export const SAVE_KEY = 'saramu_save'
export const LEGACY_KEY = 'slime_save_v1'
export const LOCK_NAME = 'saramu-adventure'
export const VERSION = 2

export const DEFAULT_KEYS = {
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD',
  spell1: 'Digit1', spell2: 'Digit2', spell3: 'Digit3', spell4: 'Digit4',
  equipment: 'KeyI', craft: 'KeyC', save: 'KeyM',
}

export const ACTION_NAMES = {
  up: '向上', down: '向下', left: '向左', right: '向右',
  spell1: '施放第 1 格', spell2: '施放第 2 格', spell3: '施放第 3 格', spell4: '施放第 4 格',
  equipment: '配裝', craft: '合成', save: '存檔',
}

export const validKey = code => typeof code === 'string'
  && /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/.test(code)

export function createProgress() {
  return {
    gold: 0, best: 0, passives: [], recipes: [], talents: [], talentStats: {},
    achievements: { kills: 0, healing: 0, flawless: 0, casts: 0, damageTaken: 0, sold: 0, potions: 0 },
    autoAllocate: { enabled: false, order: [], index: 0 },
    keys: { ...DEFAULT_KEYS },
    materials: Object.fromEntries(Object.keys(ELEMENTS).map(key => [key, 0])),
  }
}

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const whole = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max
const has = (record, key) => typeof key === 'string' && Object.hasOwn(record, key)
const numbers = (record, keys) => isRecord(record) && keys.every(key => Number.isFinite(record[key]))
const pos = object => numbers(object, ['x', 'y'])
  && object.x >= 0 && object.x < WIDTH && object.y >= 0 && object.y < HEIGHT
const slots = (list, size, allowed) => Array.isArray(list) && list.length === size
  && list.every(id => id === null || allowed(id)) && new Set(list.filter(Boolean)).size === list.filter(Boolean).length
const uniqueStrings = list => Array.isArray(list) && list.every(item => typeof item === 'string')
  && new Set(list).size === list.length

function validAutoAllocate(auto) {
  return isRecord(auto) && typeof auto.enabled === 'boolean' && Array.isArray(auto.order)
    && auto.order.length <= Object.keys(STATS).length
    && auto.order.every(id => has(STATS, id))
    && new Set(auto.order).size === auto.order.length
    && whole(auto.index, 0, Math.max(0, auto.order.length - 1))
    && (!auto.enabled || auto.order.length > 0)
}

function validProgress(progress) {
  if (!isRecord(progress) || !whole(progress.gold) || !whole(progress.best, 0, 10)
    || !Array.isArray(progress.passives) || !progress.passives.every(id => has(PASSIVES, id))
    || new Set(progress.passives).size !== progress.passives.length
    || !uniqueStrings(progress.recipes) || !progress.recipes.every(id => FUSIONS.some(fusion => fusion.id === id))
    || !uniqueStrings(progress.talents)
    || !isRecord(progress.talentStats) || !Object.values(progress.talentStats).every(value => Number.isFinite(value) && value >= 0)
    || (progress.achievements !== undefined && (
      !isRecord(progress.achievements)
      || !['kills', 'healing', 'flawless', 'casts', 'damageTaken', 'sold', 'potions'].every(id => progress.achievements[id] === undefined || whole(progress.achievements[id]))
    ))
    || !validAutoAllocate(progress.autoAllocate)
    || !isRecord(progress.materials) || !Object.keys(ELEMENTS).every(id => whole(progress.materials[id], 0, 999))
    || !isRecord(progress.keys)) return false
  const keys = Object.keys(DEFAULT_KEYS).map(action => progress.keys[action])
  return keys.every(validKey) && new Set(keys).size === keys.length
}

function validRun(run, progress) {
  if (!isRecord(run) || !Array.isArray(run.route) || run.route.length !== 5 || ![1, 2, 3].includes(run.route.indexOf('tower'))
    || !NORMAL_ROOMS.every(room => run.route.includes(room))
    || !['hub', 'combat', 'intermission', 'cleared'].includes(run.phase)
    || !numbers(run, ['time', 'delay']) || run.result !== null || run.ending !== null) return false
  const inHub = run.phase === 'hub'
  if (inHub) {
    if (run.roomIndex !== 0 || run.wave !== 0 || run.completed !== 0
      || run.egg !== null || run.towerOutcome !== null || run.sprouts !== null
      || !Array.isArray(run.enemies) || run.enemies.length !== 0) return false
  } else if (!whole(run.roomIndex, 0, 4) || !whole(run.wave, run.roomIndex * 2 + 1, run.roomIndex * 2 + 2)
    || !whole(run.completed, 0, 9)) return false
  if (run.towerOutcome !== null && run.towerOutcome !== 'survived' && run.towerOutcome !== 'broken') return false
  const towerIdx = run.route.indexOf('tower')
  if (!inHub) {
    if ((run.roomIndex > towerIdx || (run.roomIndex === towerIdx && run.phase === 'cleared'))
      && run.towerOutcome === null) return false
    if (run.roomIndex < towerIdx && run.towerOutcome !== null) return false
    if (run.roomIndex === towerIdx && run.egg?.hits === 100 && run.towerOutcome !== 'broken') return false
  }
  const player = run.player
  if (!pos(player) || !numbers(player, [
    'fx', 'fy', 'hp', 'mana', 'shield',
    'attackCooldown', 'attackCooldownMax', 'healCooldown', 'healCooldownMax',
    'hurt', 'casting',
  ])
    || player.hp <= 0 || !whole(player.level, 1) || !whole(player.points) || !whole(player.xp)
    || typeof player.decoy !== 'boolean' || !isRecord(player.stats) || !Object.keys(STATS).every(id => whole(player.stats[id]))
    || !isRecord(player.spells) || !Object.entries(player.spells).every(([id, level]) => has(SPELLS, id) && whole(level, 1))
    || !slots(player.slots, 4, id => has(player.spells, id))
    || (player.passive !== null && (!isRecord(player.passive) || !progress.passives.includes(player.passive.id)
      || !has(PASSIVES, player.passive.id)))
    || player.talent !== null) return false
  if (!inHub && run.route[run.roomIndex] === 'tower'
    ? !whole(run.egg?.hits, 0, 100) || !numbers(run.egg, ['flash'])
    : run.egg !== null) return false
  if (run.phase === 'cleared') {
    if (!Array.isArray(run.sprouts) || run.sprouts.length !== 3
      || !run.sprouts.every(point => pos(point) && has(ELEMENTS, point.element) && typeof point.taken === 'boolean')) return false
  } else if (run.sprouts !== null) return false
  return Array.isArray(run.enemies)
    && run.enemies.every(enemy => pos(enemy) && has(ENEMY_TYPES, enemy.type)
      && numbers(enemy, ['id', 'hp', 'maxHp', 'radius', 'speed', 'damage', 'attack', 'hurt', 'slow', 'poison', 'stun', 'burn']))
    && Array.isArray(run.projectiles)
    && run.projectiles.every(shot => pos(shot) && typeof shot.id === 'string' && isAttackSpell(shot.id)
      && numbers(shot, ['vx', 'vy', 'damage', 'life', 'angle', 'turn', 'radius', 'steerDelay', 'bounces', 'pierce'])
      && typeof shot.bounceEnemies === 'boolean' && isRecord(shot.hits))
}

function migrateV1(save) {
  const src = save.progress
  if (!isRecord(src) || !Array.isArray(src.passives) || !src.passives.every(id => typeof id === 'string')) {
    throw new Error('invalid v1 progress')
  }
  const progress = {
    gold: src.gold, best: src.best, passives: [], recipes: [], talents: [], talentStats: {},
    achievements: { kills: 0, healing: 0, flawless: 0, casts: 0, damageTaken: 0, sold: 0, potions: 0 },
    autoAllocate: { enabled: false, order: [], index: 0 },
    keys: src.keys, materials: src.materials,
  }
  let adventure = null
  if (save.adventure !== null) {
    const v1 = save.adventure
    if (!isRecord(v1) || !Array.isArray(v1.route) || !isRecord(v1.player)
      || !Array.isArray(v1.enemies) || !Array.isArray(v1.projectiles)
      || v1.result !== null || typeof v1.safe !== 'boolean'
      || !['combat', 'intermission', 'cleared'].includes(v1.phase)) throw new Error('invalid v1 adventure')
    const roomId = whole(v1.roomIndex, 0, v1.route.length - 1) ? v1.route[v1.roomIndex] : null
    const room = has(ROOMS, roomId) ? ROOMS[roomId] : null
    if (!room) throw new Error('invalid v1 room')
    const towerIdx = v1.route.indexOf('tower')
    let towerOutcome = null
    if (towerIdx !== -1 && v1.roomIndex > towerIdx) {
      towerOutcome = v1.player.decoy ? 'survived' : 'broken'
    } else if (v1.roomIndex === towerIdx) {
      if (v1.egg?.hits === 100) towerOutcome = 'broken'
      else if (v1.phase === 'cleared') towerOutcome = 'survived'
    }
    let sprouts = null
    if (v1.phase === 'cleared') {
      if (!isRecord(v1.grove) || !Array.isArray(v1.grove.points) || v1.grove.points.length !== 3
        || !Array.isArray(room.sproutSpots) || room.sproutSpots.length < 3) throw new Error('invalid v1 grove')
      sprouts = v1.grove.points.map((point, index) => {
        if (!isRecord(point)) throw new Error('invalid v1 sprout')
        const spot = room.sproutSpots[index]
        return { x: spot.x, y: spot.y, element: point.element, taken: point.taken }
      })
    }
    const player = {
      ...v1.player,
      passive: null,
      talent: null,
      attackCooldownMax: v1.player.attackCooldown > 0 ? v1.player.attackCooldown : 0,
      healCooldownMax: v1.player.healCooldown > 0 ? v1.player.healCooldown : 0,
      ...(v1.safe ? { x: ENTRANCE.x, y: ENTRANCE.y } : {}),
    }
    delete player.passives
    const enemies = v1.enemies.map(enemy => (isRecord(enemy) ? { ...enemy, stun: 0, burn: 0 } : enemy))
    const projectiles = v1.projectiles.map(shot => {
      if (!isRecord(shot)) return shot
      const next = { ...shot, bounceEnemies: false }
      delete next.toxic
      return next
    })
    adventure = {
      route: v1.route, roomIndex: v1.roomIndex, wave: v1.wave, completed: v1.completed, time: v1.time,
      player, phase: v1.phase, delay: v1.delay, enemies, projectiles, sprouts, egg: v1.egg,
      towerOutcome, result: null, ending: null,
    }
  }
  if (!whole(save.savedAt) || !validProgress(progress)
    || (adventure !== null && !validRun(adventure, progress))) throw new Error('invalid snapshot')
  return { progress, adventure, savedAt: save.savedAt, error: null }
}

export function readSave(storage) {
  const progress = createProgress()
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (raw === null) {
      let legacy
      try { legacy = JSON.parse(storage.getItem(LEGACY_KEY)) } catch { /* A malformed legacy save has no valid coins. */ }
      if (whole(legacy?.player?.gold)) progress.gold = legacy.player.gold
      return { progress, adventure: null, savedAt: null, error: null }
    }
    const save = JSON.parse(raw)
    if (save?.version === 1) return migrateV1(save)
    if (save?.version !== VERSION || !whole(save.savedAt)) throw new Error('invalid snapshot')
    if (!isRecord(save.progress)) throw new Error('invalid snapshot')
    if (!isRecord(save.progress.achievements)) save.progress.achievements = createProgress().achievements
    for (const [key, value] of Object.entries(createProgress().achievements)) {
      if (!whole(save.progress.achievements[key])) save.progress.achievements[key] = value
    }
    if (!validProgress(save.progress)
      || (save.adventure !== null && !validRun(save.adventure, save.progress))) throw new Error('invalid snapshot')
    return { progress: save.progress, adventure: save.adventure, savedAt: save.savedAt, error: null }
  } catch {
    return { progress, adventure: null, savedAt: null, error: '無法讀取存檔，本次遊玩期間將保留原始資料。' }
  }
}

export function writeSave(storage, progress, adventure) {
  try {
    const savedAt = Date.now()
    storage.setItem(SAVE_KEY, JSON.stringify({ version: VERSION, savedAt, progress, adventure }))
    return savedAt
  } catch {
    return null
  }
}

export function createWriter(locks) {
  let releaseLock = null
  let request = null
  return {
    get held() { return releaseLock !== null },
    async acquire() {
      if (releaseLock) return 'acquired'
      if (request) await request
      if (releaseLock) return 'acquired'
      if (!locks) return 'unsupported'
      return new Promise(resolve => {
        request = locks.request(LOCK_NAME, { ifAvailable: true }, lock => {
          if (!lock) {
            resolve('busy')
            return
          }
          return new Promise(release => {
            releaseLock = release
            resolve('acquired')
          })
        }).catch(() => resolve('unsupported')).finally(() => { request = null })
      })
    },
    release() {
      const release = releaseLock
      releaseLock = null
      release?.()
    },
  }
}
