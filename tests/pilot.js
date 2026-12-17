import { aim } from '../src/combat.js'
import { activeRoom, DIST, EGG, EXIT, HUB_PORTAL, isFree } from '../src/map.js'
import { maxHp, moveSpeed } from '../src/player.js'
import { SPELLS } from '../src/skills.js'

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const directions = [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]

// Drive the same movement, shortcut, and shop actions that a player can use.
export function pilot(run, progress, sacrificeEgg = false) {
  const p = run.player
  if (run.phase === 'hub') return { destination: { ...HUB_PORTAL } }
  if (run.phase === 'cleared') return { destination: { ...EXIT } }
  if (run.phase === 'intermission') return {}
  if (p.hp < maxHp(p) * .57 && progress.gold >= 10 && !p.shield) return { potion: true }
  const room = activeRoom(run)
  const egg = run.egg && run.egg.hits < 100
  if (egg && sacrificeEgg) {
    const near = run.enemies.filter(enemy => !enemy.attacksEgg)
    if (near.length === 0) return {}
  }
  const enemies = egg && sacrificeEgg ? run.enemies.filter(enemy => !enemy.attacksEgg) : run.enemies
  const towerThreat = egg && !sacrificeEgg
  const attackReady = p.attackCooldown === 0 && p.mana >= SPELLS.bolt.mana
  let bestScore = -Infinity
  let action = {}
  const threats = towerThreat ? enemies.filter(enemy => !enemy.attacksEgg) : enemies
  for (const [dx, dy] of directions) {
    const norm = Math.hypot(dx, dy)
    const fx = norm ? dx / norm : p.fx
    const fy = norm ? dy / norm : p.fy
    const step = norm ? moveSpeed(p) / 60 : 0
    const future = { x: p.x + step * fx, y: p.y + step * fy, fx, fy }
    if (!isFree(room, future.x, future.y, 6)) continue
    const target = aim(room, future, enemies, SPELLS.bolt.range)
    const threatDistance = Math.min(110, ...threats.map(enemy => DIST(future, enemy)))
    const targetDistance = Math.min(250, ...enemies.map(enemy => DIST(future, enemy)))
    const space = Math.min(future.x - 16, 464 - future.x, future.y - 32, 240 - future.y, 42)
    let score = Math.min(threatDistance, 72) * (threatDistance < 39 ? 4 : 2)
      + space * (threatDistance < 65 ? .8 : .3)
    score -= Math.abs(targetDistance - (towerThreat ? 70 : 88)) * (towerThreat ? .85 : .52)
    if (towerThreat) score -= Math.max(0, DIST(future, EGG) - 77) * .6
    if (target) score += (attackReady ? 38 : 5) + (towerThreat && target.attacksEgg ? 5 : 0)
    if (!dx && !dy) score -= .3
    if (attackReady && target && targetDistance < 24) score -= 12
    if (score > bestScore) {
      bestScore = score
      action = { dx, dy, slots: target && attackReady ? [0] : [] }
    }
  }
  if (!action.slots?.length && !enemies.some(enemy => DIST(enemy, p) <= 155)
    && !enemies.some(enemy => aim(room, { ...p, fx: Math.sign(enemy.x - p.x), fy: Math.sign(enemy.y - p.y) }, [enemy], 260))) {
    const closest = [...enemies].sort((a, b) => DIST(a, p) - DIST(b, p))[0]
    if (closest) return { destination: { x: closest.x, y: closest.y } }
  }
  return action
}
