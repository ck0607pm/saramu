import { ELEMENTS, PASSIVES, SPELLS, STATS } from './skills.js'
import { HEIGHT, NORMAL_ROOMS, WIDTH } from './map.js'
import { ENEMY_TYPES } from './enemies.js'

export const SAVE_KEY = 'saramu_save'
export const LEGACY_KEY = 'slime_save_v1'
export const LOCK_NAME = 'saramu-adventure'
const VERSION = 1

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
    gold: 0, best: 0, passives: [], keys: { ...DEFAULT_KEYS },
    materials: Object.fromEntries(Object.keys(ELEMENTS).map(key => [key, 0])),
  }
}

const whole = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max
const has = (record, key) => typeof key === 'string' && Object.hasOwn(record, key)
const numbers = (record, keys) => record && keys.every(key => Number.isFinite(record[key]))
const pos = object => numbers(object, ['x', 'y'])
  && object.x >= 0 && object.x < WIDTH && object.y >= 0 && object.y < HEIGHT
const slots = (list, size, allowed) => Array.isArray(list) && list.length === size
  && list.every(id => id === null || allowed(id)) && new Set(list.filter(Boolean)).size === list.filter(Boolean).length

function validProgress(progress) {
  if (!progress || !whole(progress.gold) || !whole(progress.best, 0, 10)
    || !Array.isArray(progress.passives) || !progress.passives.every(id => has(PASSIVES, id))
    || new Set(progress.passives).size !== progress.passives.length
    || !progress.materials || !Object.keys(ELEMENTS).every(id => whole(progress.materials[id], 0, 999))
    || !progress.keys) return false
  const keys = Object.keys(DEFAULT_KEYS).map(action => progress.keys[action])
  return keys.every(validKey) && new Set(keys).size === keys.length
}

function validRun(run, progress) {
  if (!run || !Array.isArray(run.route) || run.route.length !== 5 || ![1, 2, 3].includes(run.route.indexOf('tower'))
    || !NORMAL_ROOMS.every(room => run.route.includes(room)) || !whole(run.roomIndex, 0, 4)
    || !whole(run.wave, run.roomIndex * 2 + 1, run.roomIndex * 2 + 2) || !whole(run.completed, 0, 9)
    || !numbers(run, ['time', 'delay']) || !['combat', 'intermission', 'cleared'].includes(run.phase)
    || typeof run.safe !== 'boolean' || run.result !== null) return false
  const player = run.player
  if (!pos(player) || !numbers(player, ['fx', 'fy', 'hp', 'mana', 'shield', 'attackCooldown', 'healCooldown', 'hurt', 'casting'])
    || player.hp <= 0 || !whole(player.level, 1) || !whole(player.points) || !whole(player.xp)
    || typeof player.decoy !== 'boolean' || !player.stats || !Object.keys(STATS).every(id => whole(player.stats[id]))
    || !player.spells || !Object.entries(player.spells).every(([id, level]) => has(SPELLS, id) && whole(level, 1))
    || !slots(player.slots, 4, id => has(player.spells, id))
    || !slots(player.passives, 3, id => progress.passives.includes(id))) return false
  if (run.route[run.roomIndex] === 'tower' ? !run.egg || !whole(run.egg.hits, 0, 100) || !numbers(run.egg, ['flash']) : run.egg !== null) return false
  if (run.phase === 'cleared') {
    if (!run.grove || typeof run.grove.visited !== 'boolean' || (run.safe && !run.grove.visited)
      || !Array.isArray(run.grove.points) || run.grove.points.length !== 3
      || !run.grove.points.every(point => pos(point) && has(ELEMENTS, point.element) && typeof point.taken === 'boolean')) return false
  } else if (run.safe || run.grove !== null) return false
  return Array.isArray(run.enemies)
    && run.enemies.every(enemy => pos(enemy) && has(ENEMY_TYPES, enemy.type)
      && numbers(enemy, ['id', 'hp', 'maxHp', 'radius', 'speed', 'damage', 'attack', 'hurt', 'slow', 'poison']))
    && Array.isArray(run.projectiles)
    && run.projectiles.every(shot => pos(shot) && has(SPELLS, shot.id) && shot.id !== 'heal'
      && numbers(shot, ['vx', 'vy', 'damage', 'life', 'angle', 'turn', 'radius', 'steerDelay', 'bounces', 'pierce'])
      && shot.hits && typeof shot.hits === 'object')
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
    if (save?.version !== VERSION || !whole(save.savedAt) || !validProgress(save.progress)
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
