import { cast, updateProjectiles, updateZones } from './combat.js'
import { spawnEnemies, updateEnemies } from './enemies.js'
import { activeRoom, DIST, ENTRANCE, EXIT, HUB_PORTAL, isFree, NORMAL_ROOMS, pickSproutSpots, slide, waypoint } from './map.js'
import { createPlayer, earnXp, grantDecoy, moveSpeed, PLAYER_RADIUS, revive, tickPlayer } from './player.js'
import { addMaterial, BASE_DROP_CHANCE, ELEMENTS, STATS } from './skills.js'

const elementIds = Object.keys(ELEMENTS)
export const STEP = 1 / 60
export const INTERMISSION = 1.5
export const GATE_RADIUS = 12
const randomElement = random => elementIds[Math.floor(random() * elementIds.length)]

function startWave(run, room) {
  run.phase = 'combat'
  run.delay = 0
  run.enemies = spawnEnemies(run, room)
}

function enterRoom(run) {
  Object.assign(run.player, ENTRANCE, { fx: 1, fy: 0, moving: false })
  run.projectiles = []
  run.zones = []
  run.sprouts = null
  const room = activeRoom(run)
  run.egg = room.id === 'tower' ? { hits: 0, flash: 0 } : null
  startWave(run, room)
}

export function enterBattle(run, events = null) {
  run.roomIndex = 0
  run.wave = 1
  run.phase = 'combat'
  enterRoom(run)
  if (events) events.push({ kind: 'enter', text: activeRoom(run).name })
}

export function newAdventure(random = Math.random) {
  const route = [...NORMAL_ROOMS]
  for (let i = route.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[route[i], route[j]] = [route[j], route[i]]
  }
  route.splice(1 + Math.floor(random() * 3), 0, 'tower')
  return {
    route, roomIndex: 0, wave: 0, completed: 0, time: 0, player: createPlayer(),
    phase: 'hub', delay: 0, enemies: [], projectiles: [], zones: [],
    sprouts: null, egg: null, towerOutcome: null, result: null, ending: null,
  }
}

function movePlayer(run, room, input, dt) {
  const p = run.player
  let { dx = 0, dy = 0 } = input
  let limit = Infinity
  if (!dx && !dy && input.destination) {
    const point = waypoint(room, p, input.destination, PLAYER_RADIUS)
    dx = point.x - p.x
    dy = point.y - p.y
    limit = Math.hypot(dx, dy)
    if (DIST(p, input.destination) < .1 || !limit) input.destination = null
  }
  const length = Math.hypot(dx, dy)
  p.moving = false
  if (!length) return
  const x = p.x
  const y = p.y
  const distance = Math.min(moveSpeed(p) * dt, limit)
  slide(room, p, dx / length * distance, dy / length * distance, PLAYER_RADIUS)
  const moved = Math.hypot(p.x - x, p.y - y)
  if (!moved) return
  p.moving = true
  p.fx = (p.x - x) / moved
  p.fy = (p.y - y) / moved
}

function pickMaterials(run, progress, events) {
  for (const point of run.sprouts) {
    if (point.taken || DIST(run.player, point) > 13) continue
    point.taken = true
    addMaterial(progress, point.element)
    events.push({ kind: 'gather', ...point, color: ELEMENTS[point.element].color })
  }
}

export function stepAdventure(run, progress, input, random = Math.random, dt = STEP) {
  if (run.result) return []
  const events = []
  const room = activeRoom(run)
  run.time += dt
  tickPlayer(run.player, dt)
  movePlayer(run, room, input, dt)
  for (const slot of input.slots ?? []) {
    if (cast(run, room, slot, events)) progress.achievements.casts = (progress.achievements.casts ?? 0) + 1
  }

  if (run.egg) run.egg.flash = Math.max(0, run.egg.flash - dt)
  if (run.phase === 'hub') {
    updateProjectiles(run, room, dt, events)
    if (DIST(run.player, HUB_PORTAL) <= GATE_RADIUS) {
      input.destination = null
      enterBattle(run, events)
    }
    return events
  }
  if (run.phase === 'combat') {
    const eggIntact = run.egg && run.egg.hits < 100
    // Enemies can land an attack during the same step as the last projectile.
    const { hp, shield } = run.player
    updateZones(run, dt)
    updateEnemies(run, room, dt)
    if (run.player.hp < hp || run.player.shield < shield) {
      events.push({ kind: 'hurt', x: run.player.x, y: run.player.y, color: '#ff9693' })
    }
    updateProjectiles(run, room, dt, events)
    if (eggIntact && run.egg.hits === 100) {
      run.towerOutcome = 'broken'
      events.push({ kind: 'egg', text: '蛋已破裂，敵人轉向你' })
    }
    run.enemies = run.enemies.filter(enemy => {
      if (enemy.hp > 0) return true
      const { gained, allocated } = earnXp(run.player, 8, progress.autoAllocate)
      progress.gold += 10
      progress.achievements.kills = (progress.achievements.kills ?? 0) + 1
      if (random() < BASE_DROP_CHANCE + .03 * run.player.stats.luck) addMaterial(progress, randomElement(random))
      events.push({ kind: 'kill', x: enemy.x, y: enemy.y, color: '#ffc0a0' })
      if (gained > 0) {
        events.push({
          kind: 'level',
          text: allocated.length
            ? `升級，自動配點 ${allocated.map(id => `${STATS[id][0]} +1`).join('、')}`
            : `升級，獲得 ${gained} 點能力點數`,
        })
      }
      return false
    })

    if (run.player.hp <= 0) {
      if (revive(run.player)) events.push({ kind: 'revive', text: '替身消耗，已原地復活', x: run.player.x, y: run.player.y, color: '#d2a4ff' })
      else {
        Object.assign(run, newAdventure(random))
        input.destination = null
        return [...events, { kind: 'death', text: '生命歸零，已回歸初始地圖' }]
      }
    }
    if (run.enemies.length) return events

    run.completed = run.wave
    progress.best = Math.max(progress.best, run.completed)
    progress.gold += 25
    addMaterial(progress, randomElement(random))
    addMaterial(progress, randomElement(random))
    if (run.wave === 10) {
      run.result = 'victory'
      run.ending = run.towerOutcome === 'broken' ? 'broken' : 'guardian'
      events.push({ kind: 'result', outcome: 'victory', ending: run.ending })
    } else if (run.wave % 2) {
      run.phase = 'intermission'
      run.delay = INTERMISSION
      events.push({ kind: 'wave', text: '第一波清除，準備第二波' })
    } else {
      run.phase = 'cleared'
      run.sprouts = pickSproutSpots(room, run.player, 3).map(point => ({ ...point, element: randomElement(random), taken: false }))
      if (run.egg) {
        if (run.egg.hits < 100) {
          run.towerOutcome = 'survived'
          grantDecoy(run.player)
          events.push({ kind: 'reward', text: '守塔成功，獲得替身與護盾' })
        } else {
          run.towerOutcome = 'broken'
        }
      }
      events.push({ kind: 'clear', text: '房間已清除，晶芽與出口已出現' })
    }
    return events
  }

  updateProjectiles(run, room, dt, events)
  if (run.phase === 'intermission') {
    run.delay -= dt
    if (run.delay <= 1e-9) {
      run.wave++
      startWave(run, room)
      events.push({ kind: 'wave', text: '第二波開始' })
    }
  } else {
    pickMaterials(run, progress, events)
    if (DIST(run.player, EXIT) <= GATE_RADIUS) {
      run.roomIndex++
      run.wave++
      run.phase = 'combat'
      enterRoom(run)
      input.destination = null
      events.push({ kind: 'room', text: activeRoom(run).name })
    }
  }
  return events
}

export function setDestination(run, input, point) {
  if (!isFree(activeRoom(run), point.x, point.y, PLAYER_RADIUS)) return false
  input.destination = point
  return true
}

export function fixedClock(update) {
  let last = null
  let remainder = 0
  return {
    reset() {
      last = null
      remainder = 0
    },
    frame(timestamp) {
      if (last !== null) remainder += Math.min(5 * STEP, Math.max(0, (timestamp - last) / 1000))
      last = timestamp
      const steps = Math.min(5, Math.floor((remainder + 1e-9) / STEP))
      remainder = Math.max(0, remainder - steps * STEP)
      for (let i = 0; i < steps; i++) {
        if (update() === false) break
      }
    },
  }
}
