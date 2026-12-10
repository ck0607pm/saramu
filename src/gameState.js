import { cast, updateProjectiles } from './combat.js'
import { spawnEnemies, updateEnemies } from './enemies.js'
import { activeRoom, DIST, ENTRANCE, EXIT, GATHER_GATE, isFree, NORMAL_ROOMS, RETURN_GATE, ROOMS, slide, waypoint } from './map.js'
import { createPlayer, earnXp, grantDecoy, moveSpeed, PLAYER_RADIUS, revive, tickPlayer } from './player.js'
import { addMaterial, BASE_DROP_CHANCE, ELEMENTS } from './skills.js'

const elementIds = Object.keys(ELEMENTS)
const grovePoints = [{ x: 136, y: 102 }, { x: 237, y: 188 }, { x: 370, y: 121 }]
export const STEP = 1 / 60
export const INTERMISSION = 1.5
const GATE_RADIUS = 12
const randomElement = random => elementIds[Math.floor(random() * elementIds.length)]

function startWave(run, room) {
  run.phase = 'combat'
  run.delay = 0
  run.enemies = spawnEnemies(run, room)
}

function enterRoom(run) {
  Object.assign(run.player, ENTRANCE, { fx: 1, fy: 0, moving: false })
  run.projectiles = []
  run.grove = null
  run.safe = false
  const room = activeRoom(run)
  run.egg = room.id === 'tower' ? { hits: 0, flash: 0 } : null
  startWave(run, room)
}

export function newAdventure(random = Math.random) {
  const route = [...NORMAL_ROOMS]
  for (let i = route.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[route[i], route[j]] = [route[j], route[i]]
  }
  route.splice(1 + Math.floor(random() * 3), 0, 'tower')
  const run = {
    route, roomIndex: 0, wave: 1, completed: 0, time: 0, player: createPlayer(),
    phase: 'combat', delay: 0, enemies: [], projectiles: [],
    safe: false, grove: null, egg: null, result: null,
  }
  enterRoom(run)
  return run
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
  for (const point of run.grove.points) {
    if (point.taken || DIST(run.player, point) > 13) continue
    point.taken = true
    addMaterial(progress, point.element)
    events.push({ kind: 'gather', ...point, color: ELEMENTS[point.element].color })
  }
}

function useGate(run, input, events) {
  const p = run.player
  if (run.safe) {
    if (DIST(p, RETURN_GATE) > GATE_RADIUS) return
    run.safe = false
    Object.assign(p, { x: GATHER_GATE.x + 18, y: GATHER_GATE.y })
    events.push({ kind: 'room', text: ROOMS[run.route[run.roomIndex]].name })
  } else if (DIST(p, EXIT) <= GATE_RADIUS) {
    run.roomIndex++
    run.wave++
    enterRoom(run)
    events.push({ kind: 'room', text: activeRoom(run).name })
  } else if (!run.grove.visited && DIST(p, GATHER_GATE) <= GATE_RADIUS) {
    run.grove.visited = true
    run.safe = true
    Object.assign(p, { x: 66, y: RETURN_GATE.y })
    events.push({ kind: 'room', text: ROOMS.grove.name })
  } else {
    return
  }
  run.projectiles = []
  input.destination = null
}

export function stepAdventure(run, progress, input, random = Math.random, dt = STEP) {
  if (run.result) return []
  const events = []
  const room = activeRoom(run)
  run.time += dt
  tickPlayer(run.player, dt)
  movePlayer(run, room, input, dt)
  for (const slot of input.slots ?? []) cast(run, room, slot, events)

  if (run.egg) run.egg.flash = Math.max(0, run.egg.flash - dt)
  if (run.phase === 'combat') {
    const eggIntact = run.egg && run.egg.hits < 100
    // Enemies can land an attack during the same step as the last projectile.
    const { hp, shield } = run.player
    updateEnemies(run, room, dt)
    if (run.player.hp < hp || run.player.shield < shield) {
      events.push({ kind: 'hurt', x: run.player.x, y: run.player.y, color: '#ff9693' })
    }
    updateProjectiles(run, room, dt, events)
    if (eggIntact && run.egg.hits === 100) events.push({ kind: 'egg', text: '蛋已破裂，敵人轉向你' })
    run.enemies = run.enemies.filter(enemy => {
      if (enemy.hp > 0) return true
      const level = run.player.level
      earnXp(run.player, 8)
      progress.gold += 10
      if (random() < BASE_DROP_CHANCE + .03 * run.player.stats.luck) addMaterial(progress, randomElement(random))
      events.push({ kind: 'kill', x: enemy.x, y: enemy.y, color: '#ffc0a0' })
      if (run.player.level !== level) events.push({ kind: 'level', text: '升級，獲得 1 點能力點數' })
      return false
    })

    if (run.player.hp <= 0) {
      if (revive(run.player)) events.push({ kind: 'revive', text: '替身消耗，已原地復活', x: run.player.x, y: run.player.y, color: '#d2a4ff' })
      else {
        run.result = 'defeat'
        return [...events, { kind: 'result', outcome: run.result }]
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
      events.push({ kind: 'result', outcome: run.result })
    } else if (run.wave % 2) {
      run.phase = 'intermission'
      run.delay = INTERMISSION
      events.push({ kind: 'wave', text: '第一波清除，準備第二波' })
    } else {
      run.phase = 'cleared'
      run.grove = { visited: false, points: grovePoints.map(point => ({ ...point, element: randomElement(random), taken: false })) }
      if (run.egg && run.egg.hits < 100) {
        grantDecoy(run.player)
        events.push({ kind: 'reward', text: '守塔成功，獲得替身與護盾' })
      }
      events.push({ kind: 'clear', text: '房間已清除，出口已開啟' })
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
    if (run.safe) pickMaterials(run, progress, events)
    useGate(run, input, events)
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
