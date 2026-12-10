import { circleImpact, DIST, wallImpact } from './map.js'
import { heal } from './player.js'
import { SPELLS } from './skills.js'

const HIT_RADIUS = 2
const ORBIT_SPEED = 5.4
const EPSILON = .01

export function aim(room, player, enemies, range) {
  let best = null
  let bestAngle = -Infinity
  let bestDistance = Infinity
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue
    const x = enemy.x - player.x
    const y = enemy.y - player.y
    const distance = Math.hypot(x, y)
    if (!distance || distance > range) continue
    const angle = (x * player.fx + y * player.fy) / distance
    if (angle < -1e-9 || angle < bestAngle - 1e-9
      || (Math.abs(angle - bestAngle) <= 1e-9 && distance >= bestDistance)) continue
    if (wallImpact(room, player.x, player.y, x, y)) continue
    best = enemy
    bestAngle = angle
    bestDistance = distance
  }
  return best
}

export function manaCost(player, id) {
  return SPELLS[id].mana * (player.passives.includes('economy') ? .8 : 1)
}

export function cast(run, room, slot, events) {
  const p = run.player
  const id = p.slots[slot]
  const spell = SPELLS[id]
  if (!spell) return false
  const healing = id === 'heal'
  const timer = healing ? 'healCooldown' : 'attackCooldown'
  const mana = manaCost(p, id)
  if (p[timer] > 0 || p.mana < mana) return false
  p.mana -= mana
  p[timer] = spell.cooldown * (p.passives.includes('haste') ? .8 : 1)
  p.casting = .19
  if (healing) {
    events.push({ kind: 'cast', spell: id, x: p.x, y: p.y, color: spell.color })
    heal(p, spell.healing + 8 * (p.spells.heal - 1))
    return true
  }
  const enemy = aim(room, p, run.enemies, spell.range)
  const angle = enemy ? Math.atan2(enemy.y - p.y, enemy.x - p.x) : Math.atan2(p.fy, p.fx)
  events.push({ kind: 'cast', spell: id, angle, x: p.x, y: p.y, color: spell.color })
  const damage = (spell.damage + 2 * p.stats.strength) * (p.passives.includes('power') ? 1.2 : 1)
  const orbit = p.passives.includes('orbit')
  const target = p.passives.includes('homing') ? enemy?.id ?? null : null
  for (const offset of p.passives.includes('split') ? [0, -.25, .25] : [0]) {
    const heading = angle + offset
    run.projectiles.push({
      x: p.x, y: p.y, vx: Math.cos(heading) * spell.speed, vy: Math.sin(heading) * spell.speed,
      id, damage: offset ? damage * .5 : damage, life: orbit ? 3 : spell.range / spell.speed,
      orbit, angle: heading, turn: 1, radius: 0, target, steerDelay: offset ? .14 : 0,
      bounces: p.passives.includes('bounce') ? 2 : 0, toxic: p.passives.includes('poison'),
      pierce: id === 'thorn' ? 2 : 1, hits: {},
    })
  }
  return true
}

function applyHit(projectile, enemy, damage) {
  enemy.hp -= damage
  enemy.hurt = .16
  if (projectile.id === 'water') enemy.slow = 1.5
  if (projectile.toxic) enemy.poison = 3
}

function hitEnemies(run, shot, dx, dy, wallTime, events) {
  const collisions = []
  for (const enemy of run.enemies) {
    if (enemy.hp <= 0 || (shot.hits[enemy.id] ?? -Infinity) > run.time + 1e-9) continue
    const time = circleImpact(shot.x, shot.y, dx, dy, enemy, enemy.radius + HIT_RADIUS)
    if (time <= 1 && time < wallTime) collisions.push({ enemy, time })
  }
  collisions.sort((a, b) => a.time - b.time)
  for (const { enemy, time } of collisions) {
    if (enemy.hp <= 0) continue
    if (shot.orbit && shot.id === 'thorn' && !Object.hasOwn(shot.hits, enemy.id)
      && Object.keys(shot.hits).length >= 2) continue
    applyHit(shot, enemy, shot.damage)
    shot.hits[enemy.id] = shot.orbit ? run.time + .5 : Number.MAX_SAFE_INTEGER
    const point = { x: shot.x + dx * time, y: shot.y + dy * time }
    const color = SPELLS[shot.id].color
    events.push({ kind: shot.id === 'stone' ? 'splash' : 'hit', ...point, color })
    if (shot.id === 'stone') {
      for (const other of run.enemies) {
        if (other !== enemy && other.hp > 0 && DIST(point, other) <= 45) applyHit(shot, other, shot.damage * .5)
      }
    }
    if (!shot.orbit && --shot.pierce === 0) return false
  }
  return true
}

function advance(run, room, shot, dt, events) {
  const player = run.player
  if (shot.target !== null) {
    const target = run.enemies.find(enemy => enemy.id === shot.target && enemy.hp > 0)
    shot.steerDelay -= dt
    if (!target) shot.target = null
    else if (!shot.orbit && shot.steerDelay <= 0) {
      const desired = Math.atan2(target.y - shot.y, target.x - shot.x)
      const current = Math.atan2(shot.vy, shot.vx)
      const delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current))
      const angle = current + Math.max(-8 * dt, Math.min(8 * dt, delta))
      shot.vx = Math.cos(angle) * SPELLS[shot.id].speed
      shot.vy = Math.sin(angle) * SPELLS[shot.id].speed
    }
  }

  let remaining = dt
  // Resolve the remainder of the swept step after each reflection.
  while (remaining > 1e-7) {
    const angle = shot.angle + shot.turn * ORBIT_SPEED * remaining
    const radius = Math.min(33, shot.radius + remaining * 160)
    const dx = shot.orbit ? player.x + Math.cos(angle) * radius - shot.x : shot.vx * remaining
    const dy = shot.orbit ? player.y + Math.sin(angle) * radius - shot.y : shot.vy * remaining
    const wall = wallImpact(room, shot.x, shot.y, dx, dy, HIT_RADIUS)
    if (!hitEnemies(run, shot, dx, dy, wall?.t ?? Infinity, events)) return false
    if (!wall) {
      shot.x += dx
      shot.y += dy
      if (shot.orbit) {
        shot.angle = angle
        shot.radius = radius
      }
      return true
    }

    shot.x += dx * wall.t + wall.nx * EPSILON
    shot.y += dy * wall.t + wall.ny * EPSILON
    events.push({ kind: 'wall', x: shot.x, y: shot.y, nx: wall.nx, ny: wall.ny, color: '#b9a997' })
    if (!shot.bounces) return false
    shot.bounces--
    remaining *= 1 - wall.t
    if (shot.orbit) {
      shot.angle = Math.atan2(shot.y - player.y, shot.x - player.x)
      shot.radius = Math.hypot(shot.x - player.x, shot.y - player.y)
      shot.turn *= -1
      // Resume along the reversed arc on the following step.
      return true
    }
    if (wall.nx) shot.vx *= -1
    if (wall.ny) shot.vy *= -1
    shot.steerDelay = .12
  }
  return true
}

export function updateProjectiles(run, room, dt, events) {
  run.projectiles = run.projectiles.filter(shot => {
    const travel = Math.min(shot.life, dt)
    shot.life -= dt
    return travel > 1e-9 && advance(run, room, shot, travel, events) && shot.life > 1e-9
  })
}
