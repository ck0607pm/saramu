import { circleImpact, DIST, isFree, wallImpact } from './map.js'
import { heal, maxMana, maxHp } from './player.js'
import { GENERAL_BOUNCES, spellDamage, SPELLS } from './skills.js'

const HIT_RADIUS = 2
const ORBIT_SPEED = 5.4
const EPSILON = .01
const hasPassive = (player, id) => player.passive?.id === id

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
  let cost = SPELLS[id].mana
  if (hasPassive(player, 'temperance') && player.mana / maxMana(player) < .3) cost *= .7
  return cost
}

export function cast(run, room, slot, events) {
  const p = run.player
  const id = p.slots[slot]
  const spell = SPELLS[id]
  if (!spell) return false
  const healing = id === 'heal'
  const timer = healing ? 'healCooldown' : 'attackCooldown'
  const maxTimer = healing ? 'healCooldownMax' : 'attackCooldownMax'
  const mana = manaCost(p, id)
  if (p[timer] > 0 || p.mana < mana) return false
  p.mana -= mana
  let cooldown = spell.cooldown
  if (hasPassive(p, 'chastity') && p.hp >= maxHp(p)) cooldown *= .8
  p[timer] = cooldown
  p[maxTimer] = cooldown
  p.casting = .19
  if (healing) {
    events.push({ kind: 'cast', spell: id, x: p.x, y: p.y, color: spell.color })
    heal(p, spell.healing + 8 * (p.spells.heal - 1))
    return true
  }
  const enemy = aim(room, p, run.enemies, spell.range)
  const angle = enemy ? Math.atan2(enemy.y - p.y, enemy.x - p.x) : Math.atan2(p.fy, p.fx)
  events.push({ kind: 'cast', spell: id, angle, x: p.x, y: p.y, color: spell.color })
  if (id === 'black_hole') {
    run.zones ??= []
    run.zones.push({ kind: 'black_hole', x: p.x + Math.cos(angle) * 90, y: p.y + Math.sin(angle) * 90, radius: 55, life: 2.8, maxLife: 2.8 })
    return true
  }
  let damage = spellDamage(id, p.spells[id]) + 2 * p.stats.strength
  if (hasPassive(p, 'pride')) damage *= 1.25
  if (hasPassive(p, 'wrath') && p.hp / maxHp(p) < .35) damage *= 1.4
  if (hasPassive(p, 'humility') && p.shield > 0) damage *= 1.2
  const orbit = false
  const target = null
  const bounce = id === 'light_ray'
  for (const offset of [0]) {
    const heading = angle + offset
    run.projectiles.push({
      x: p.x, y: p.y, vx: Math.cos(heading) * spell.speed, vy: Math.sin(heading) * spell.speed,
      id, damage: offset ? damage * .5 : damage, life: orbit ? 3 : spell.range / spell.speed,
      orbit, angle: heading, turn: 1, radius: 0, target, steerDelay: offset ? .14 : 0,
      bounces: bounce ? GENERAL_BOUNCES : 0, bounceEnemies: false,
      pierce: id === 'blade' || id === 'light_ray' ? 999 : id === 'thorn' ? 2 : 1, hits: {},
    })
  }
  return true
}

function applyHit(projectile, enemy, damage) {
  enemy.hp -= damage
  enemy.hurt = .16
  if (projectile.id === 'blade') {
    enemy.bleed = Math.max(enemy.bleed ?? 0, 3)
  }
  if (projectile.id === 'water') enemy.slow = 1.5
}

export function updateZones(run, dt) {
  run.zones = (run.zones ?? []).filter(zone => {
    zone.life -= dt
    if (zone.kind === 'black_hole' && zone.life <= 0) {
      for (const enemy of run.enemies) {
        if (enemy.hp > 0 && DIST(enemy, zone) <= zone.radius * 1.25) enemy.hp -= 45
      }
      return false
    }
    for (const enemy of run.enemies) {
      if (enemy.hp <= 0 || DIST(enemy, zone) > zone.radius) continue
      if (zone.kind === 'water') enemy.slow = Math.max(enemy.slow, 1.5)
      if (zone.kind === 'thorn') {
        enemy.poisonStacks = Math.min(10, (enemy.poisonStacks ?? 0) + dt * 4)
        enemy.poison = Math.max(enemy.poison, 3)
      }
      if (zone.kind === 'black_hole') {
        const dx = zone.x - enemy.x
        const dy = zone.y - enemy.y
        const distance = Math.hypot(dx, dy)
        if (distance > 1) {
          const pull = Math.min(distance, 55 * dt)
          enemy.x += dx / distance * pull
          enemy.y += dy / distance * pull
        }
      }
    }
    if (zone.life <= 0) return false
    return true
  })
}

function hitEnemies(run, room, shot, dx, dy, wallTime, events) {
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
    if (shot.id === 'fireball') {
      for (const other of run.enemies) {
        if (other.hp > 0 && DIST(point, other) <= 55) {
          if (other !== enemy) applyHit(shot, other, shot.damage * .5)
          other.burn = Math.max(other.burn ?? 0, 3)
        }
      }
    }
    if (shot.id === 'water') {
      run.zones ??= []
      run.zones.push({ kind: 'water', x: point.x, y: point.y, radius: 42, life: 5, maxLife: 5 })
    }
    if (shot.id === 'thorn') {
      run.zones ??= []
      run.zones.push({ kind: 'thorn', x: point.x, y: point.y, radius: 50, life: 5, maxLife: 5 })
    }
    if (shot.id === 'stone') {
      for (const other of run.enemies) {
        if (other.hp > 0 && DIST(point, other) <= 55) {
          if (other !== enemy) applyHit(shot, other, shot.damage * .5)
          other.stun = Math.max(other.stun ?? 0, 1.2)
        }
      }
    }
    if (!shot.orbit && --shot.pierce === 0) {
      if (shot.bounces > 0 && shot.bounceEnemies) {
        shot.bounces--
        shot.pierce = 1
        shot.hits[enemy.id] = run.time + .15
        let nx = point.x - enemy.x
        let ny = point.y - enemy.y
        let normalLength = Math.hypot(nx, ny)
        if (!normalLength) {
          nx = -shot.vx
          ny = -shot.vy
          normalLength = Math.hypot(nx, ny) || 1
        }
        nx /= normalLength
        ny /= normalLength
        const push = enemy.radius + HIT_RADIUS + EPSILON
        const outX = enemy.x + nx * push
        const outY = enemy.y + ny * push
        if (isFree(room, outX, outY, HIT_RADIUS)) {
          shot.x = outX
          shot.y = outY
        } else {
          shot.x = point.x + nx * EPSILON
          shot.y = point.y + ny * EPSILON
        }
        const speed = Math.hypot(shot.vx, shot.vy)
        let next = null
        let bestDistance = Infinity
        for (const other of run.enemies) {
          if (other === enemy || other.hp <= 0 || (shot.hits[other.id] ?? -Infinity) > run.time + 1e-9) continue
          const distance = DIST(shot, other)
          if (distance > 160 || distance >= bestDistance) continue
          if (wallImpact(room, shot.x, shot.y, other.x - shot.x, other.y - shot.y, HIT_RADIUS)) continue
          next = other
          bestDistance = distance
        }
        if (next) {
          const rx = next.x - shot.x
          const ry = next.y - shot.y
          const length = Math.hypot(rx, ry)
          if (length > 0) {
            shot.vx = rx / length * speed
            shot.vy = ry / length * speed
          } else {
            shot.vx = nx * speed
            shot.vy = ny * speed
          }
        } else {
          const dot = shot.vx * nx + shot.vy * ny
          if (dot < 0) {
            shot.vx -= 2 * dot * nx
            shot.vy -= 2 * dot * ny
          } else {
            shot.vx = nx * speed
            shot.vy = ny * speed
          }
        }
        shot.steerDelay = .12
        return { bounced: true, time }
      }
      return { stop: true }
    }
  }
  return {}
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
  let steps = 0
  // Resolve the remainder of the swept step after each reflection.
  while (remaining > 1e-7 && steps++ < 16) {
    const angle = shot.angle + shot.turn * ORBIT_SPEED * remaining
    const radius = Math.min(33, shot.radius + remaining * 160)
    const dx = shot.orbit ? player.x + Math.cos(angle) * radius - shot.x : shot.vx * remaining
    const dy = shot.orbit ? player.y + Math.sin(angle) * radius - shot.y : shot.vy * remaining
    const wall = wallImpact(room, shot.x, shot.y, dx, dy, HIT_RADIUS)
    const result = hitEnemies(run, room, shot, dx, dy, wall?.t ?? Infinity, events)
    if (result.stop) return false
    if (result.bounced) {
      remaining *= 1 - result.time
      continue
    }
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
