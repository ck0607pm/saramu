export const ELEMENTS = {
  metal: { name: '金', color: '#ffcc72' },
  water: { name: '水', color: '#74dafe' },
  fire: { name: '火', color: '#ff865c' },
  wood: { name: '木', color: '#8df0a2' },
  earth: { name: '土', color: '#db9c75' },
}

export const SPELLS = {
  bolt: { name: '魔法彈', recipe: { metal: 1, water: 1 }, mana: 5, cooldown: .40, damage: 20, speed: 340, range: 260, color: '#a7fce0', detail: '直射魔力彈。' },
  fireball: { name: '火球術', recipe: { fire: 2 }, mana: 10, cooldown: .75, damage: 32, speed: 265, range: 250, color: '#ff875b', detail: '投射高威力火球。' },
  water: { name: '水彈', recipe: { water: 2 }, mana: 7, cooldown: .55, damage: 18, speed: 300, range: 245, color: '#77deff', detail: '命中後減速 25%，持續 1.5 秒。' },
  thorn: { name: '木刺', recipe: { wood: 2 }, mana: 8, cooldown: .65, damage: 22, speed: 365, range: 270, color: '#a8e773', detail: '最多貫穿兩名敵人。' },
  blade: { name: '金刃', recipe: { metal: 2 }, mana: 9, cooldown: .50, damage: 28, speed: 535, range: 310, color: '#ffde7c', detail: '速度最快的投射法術。' },
  stone: { name: '土石彈', recipe: { earth: 2 }, mana: 11, cooldown: .85, damage: 26, speed: 230, range: 240, color: '#e4a887', detail: '對命中點半徑 45 內其他敵人造成一半傷害。' },
  heal: { name: '療癒術', recipe: { water: 1, wood: 1 }, mana: 12, cooldown: 3, healing: 24, color: '#9af6ab', detail: '同時回復生命與仍持有的替身護盾。每次再合成多回復 8 點。' },
}

export const PASSIVES = {
  homing: { name: '追蹤', detail: '套用的攻擊法術只追蹤施法時鎖定的敵人。' },
  orbit: { name: '迴旋', detail: '套用的攻擊法術環繞 3 秒，每 0.5 秒可再次命中同一敵人。' },
  bounce: { name: '反彈', detail: '套用的攻擊法術命中敵人或牆壁時共用 5 次反彈。' },
  split: { name: '裂變', detail: '套用的攻擊法術增加兩發各造成 50% 傷害的側彈。' },
}

export const STATS = {
  strength: ['力量', '法術傷害 +2'],
  vitality: ['體力', '生命上限 +5'],
  agility: ['敏捷', '移速 +4'],
  focus: ['專注', '魔力上限 +4'],
  luck: ['幸運', '額外素材掉落率 +3%'],
  spirit: ['精神', '每秒魔力回復 +0.5'],
}

export const PASSIVE_PRICE = 1000
export const POTIONS = [[.3, 10], [.6, 50], [1, 100]]
export const BASE_DROP_CHANCE = .15
export const SPELL_LEVEL_BONUS = .2
export const GENERAL_BOUNCES = 5

export const isAttackSpell = id => Object.hasOwn(SPELLS, id) && id !== 'heal'
export const spellDamage = (id, level = 1) => SPELLS[id].damage * (1 + SPELL_LEVEL_BONUS * (level - 1))

export function canCraft(progress, player, id) {
  const spell = Object.hasOwn(SPELLS, id) && SPELLS[id]
  return spell && Object.entries(spell.recipe).every(([element, count]) => progress.materials[element] >= count)
}

export function craft(progress, player, id) {
  if (!canCraft(progress, player, id)) return false
  for (const [element, count] of Object.entries(SPELLS[id].recipe)) progress.materials[element] -= count
  player.spells[id] = (player.spells[id] || 0) + 1
  const emptySlot = player.slots.indexOf(null)
  if (emptySlot !== -1 && !player.slots.includes(id)) player.slots[emptySlot] = id
  return true
}

export function addMaterial(progress, element) {
  progress.materials[element] = Math.min(999, progress.materials[element] + 1)
}

export function sellMaterial(progress, element) {
  if (!Object.hasOwn(ELEMENTS, element) || !progress.materials[element]) return false
  progress.materials[element]--
  progress.gold++
  return true
}

export function buyPassive(progress, id) {
  if (!Object.hasOwn(PASSIVES, id) || progress.gold < PASSIVE_PRICE || progress.passives.includes(id)) return false
  progress.gold -= PASSIVE_PRICE
  progress.passives.push(id)
  return true
}

export function equipPassive(progress, player, id, spell) {
  if (!id) {
    player.passive = null
    return true
  }
  if (!progress.passives.includes(id) || !isAttackSpell(spell) || !Object.hasOwn(player.spells, spell)) return false
  player.passive = { id, spell }
  return true
}
