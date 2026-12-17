import { DIST, EGG, slide, waypoint, wallImpact } from './map.js'
import { damagePlayer, PLAYER_RADIUS } from './player.js'

export const BURN_DPS = 4

export const ENEMY_TYPES = {
  mite: { radius: 6, hp: 15, damage: 4, speed: 63 },
  wisp: { radius: 6, hp: 18, damage: 5, speed: 72 },
  shade: { radius: 7, hp: 25, damage: 6, speed: 52 },
  sentinel: { radius: 7, hp: 33, damage: 8, speed: 43 },
}

export function spawnEnemies(run, room) {
  const scale = 1 + .12 * (run.wave - 1)
  const count = 4 + run.wave
  const spread = room.spawns.filter(spawn => DIST(spawn, run.player) > 52)
  const origins = spread.length >= count ? spread : room.spawns
  const offset = run.wave % 2 === 1 ? 0 : Math.max(0, origins.length - count)
  return origins.slice(offset, offset + count).map((origin, i) => {
    const type = room.types[(i + (run.wave - 1) % 2) % room.types.length]
    const base = ENEMY_TYPES[type]
    return {
      ...origin, id: run.wave * 100 + i, type, radius: base.radius, speed: base.speed,
      maxHp: base.hp * scale, hp: base.hp * scale, damage: base.damage * scale,
      attacksEgg: room.id === 'tower' && i % 3 !== 2, attack: 0, hurt: 0, slow: 0, poison: 0, poisonStacks: 0, stun: 0, burn: 0, bleed: 0,
    }
  })
}

export function hitEgg(egg) {
  if (egg.hits < 100) egg.hits++
  return egg.hits === 100
}

export function updateEnemies(run, room, dt) {
  const player = run.player
  for (const enemy of run.enemies) {
    if (enemy.hp <= 0) continue
    if (enemy.poison > 0) {
      enemy.hp -= 3 * Math.min(dt, enemy.poison)
      enemy.poison = Math.max(0, enemy.poison - dt)
    }
    if (enemy.burn > 0) {
      enemy.hp -= BURN_DPS * Math.min(dt, enemy.burn)
      enemy.burn = Math.max(0, enemy.burn - dt)
    }
    if (enemy.bleed > 0) {
      enemy.hp -= 2 * Math.min(dt, enemy.bleed)
      enemy.bleed = Math.max(0, enemy.bleed - dt)
    }
    if (enemy.hp <= 0) continue
    enemy.hurt = Math.max(0, enemy.hurt - dt)
    enemy.slow = Math.max(0, enemy.slow - dt)
    if (enemy.stun > 0) {
      enemy.stun = Math.max(0, enemy.stun - dt)
      continue
    }
    enemy.attack = Math.max(0, enemy.attack - dt)
    const defending = enemy.attacksEgg && run.egg?.hits < 100
    const target = defending ? EGG : player
    const reach = enemy.radius + (defending ? 12 : PLAYER_RADIUS) + 1
    const distance = DIST(enemy, target)
    if (distance <= reach && !wallImpact(room, enemy.x, enemy.y, target.x - enemy.x, target.y - enemy.y)) {
      if (!enemy.attack) {
        enemy.attack = defending ? .85 : .9
        if (defending) {
          hitEgg(run.egg)
          run.egg.flash = .20
        } else damagePlayer(player, enemy.damage)
      }
      continue
    }
    const point = waypoint(room, enemy, target, enemy.radius)
    let dx = point.x - enemy.x
    let dy = point.y - enemy.y
    const length = Math.hypot(dx, dy)
    if (!length) continue
    const step = Math.min(length, enemy.speed * (enemy.slow ? .75 : 1) * dt)
    dx = dx / length * step
    dy = dy / length * step
    for (const other of run.enemies) {
      if (other === enemy || other.hp <= 0) continue
      const gap = DIST(enemy, other)
      const overlap = enemy.radius + other.radius - gap
      if (gap > 0 && overlap > 0) {
        dx += (enemy.x - other.x) / gap * overlap * dt * 4
        dy += (enemy.y - other.y) / gap * overlap * dt * 4
      }
    }
    slide(room, enemy, dx, dy, enemy.radius)
  }
}
