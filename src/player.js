import { HUB_SPAWN } from './map.js'
import { POTIONS, STATS } from './skills.js'

export const PLAYER_RADIUS = 6
export const maxHp = player => 100 + 5 * (player.level - 1 + player.stats.vitality)
export const maxMana = player => 60 + 3 * (player.level - 1) + 4 * player.stats.focus
export const moveSpeed = player => 180 + 4 * player.stats.agility
export const xpNeeded = player => 30 + 15 * (player.level - 1)

export function createPlayer() {
  return {
    x: HUB_SPAWN.x, y: HUB_SPAWN.y, fx: 1, fy: 0, hp: 100, mana: 60, shield: 0, decoy: false,
    level: 1, xp: 0, points: 0, stats: Object.fromEntries(Object.keys(STATS).map(key => [key, 0])),
    spells: { bolt: 1 }, slots: ['bolt', null, null, null],
    passive: null, talent: null,
    attackCooldown: 0, attackCooldownMax: 0, healCooldown: 0, healCooldownMax: 0,
    hurt: 0, casting: 0, moving: false,
  }
}

export function tickPlayer(player, dt) {
  player.mana = Math.min(maxMana(player), player.mana + (4 + .5 * player.stats.spirit) * dt)
  for (const key of ['attackCooldown', 'healCooldown', 'hurt', 'casting']) {
    player[key] = player[key] > dt + 1e-9 ? player[key] - dt : 0
  }
  if (!player.attackCooldown) player.attackCooldownMax = 0
  if (!player.healCooldown) player.healCooldownMax = 0
}

export function earnXp(player, xp, autoAllocate = null) {
  player.xp += xp
  let gained = 0
  const allocated = []
  while (player.xp >= xpNeeded(player)) {
    player.xp -= xpNeeded(player)
    player.level++
    gained++
    if (autoAllocate?.enabled && autoAllocate.order.length > 0) {
      const index = autoAllocate.index % autoAllocate.order.length
      const stat = autoAllocate.order[index]
      player.stats[stat]++
      autoAllocate.index = (index + 1) % autoAllocate.order.length
      allocated.push(stat)
    } else player.points++
  }
  return { gained, allocated }
}

export function allocatePoint(player, stat) {
  if (player.points < 1 || !Object.hasOwn(STATS, stat)) return false
  player.stats[stat]++
  player.points--
  return true
}

export function grantDecoy(player) {
  player.decoy = true
  player.shield = maxHp(player)
}

export function damagePlayer(player, damage) {
  const amount = damage
  const absorbed = Math.min(player.shield, amount)
  player.shield -= absorbed
  player.hp = Math.max(0, player.hp - (amount - absorbed))
  player.hurt = .22
}

export function revive(player) {
  if (!player.decoy) return false
  player.decoy = false
  player.shield = 0
  player.hp = maxHp(player)
  player.mana = maxMana(player)
  return true
}

export function heal(player, amount) {
  player.hp = Math.min(maxHp(player), player.hp + amount)
  if (player.decoy) player.shield = Math.min(maxHp(player), player.shield + amount)
}

export function previewPotion(progress, player, resource, tier) {
  const potion = POTIONS[tier]
  if (!potion || !['hp', 'mana'].includes(resource)) return null
  const [fraction, price] = potion
  const max = resource === 'hp' ? maxHp(player) : maxMana(player)
  const after = Math.min(max, player[resource] + max * fraction)
  const restoresShield = resource === 'hp' && player.decoy
  const shieldAfter = restoresShield ? Math.min(max, player.shield + max * fraction) : player.shield
  const full = after === player[resource] && shieldAfter === player.shield
  return { max, after, shieldAfter, price, full, affordable: progress.gold >= price }
}

export function buyPotion(progress, player, resource, tier) {
  const preview = previewPotion(progress, player, resource, tier)
  if (!preview || preview.full || !preview.affordable) return false
  player[resource] = preview.after
  player.shield = preview.shieldAfter
  progress.gold -= preview.price
  return true
}
