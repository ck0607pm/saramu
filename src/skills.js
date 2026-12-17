export const ELEMENTS = {
  metal: { name: '金', color: '#ffcc72' },
  water: { name: '水', color: '#74dafe' },
  fire: { name: '火', color: '#ff865c' },
  wood: { name: '木', color: '#8df0a2' },
  earth: { name: '土', color: '#db9c75' },
}

export const SPELLS = {
  bolt: { name: '魔法彈', recipe: { metal: 1, water: 1 }, mana: 5, cooldown: .40, damage: 20, speed: 340, range: 260, color: '#a7fce0', detail: '直射魔力彈。' },
  fireball: { name: '爆炎術', recipe: { fire: 2 }, mana: 10, cooldown: .75, damage: 32, speed: 265, range: 250, color: '#ff875b', detail: '命中時範圍爆炸並施加燃燒。' },
  water: { name: '潮濕術', recipe: { water: 2 }, mana: 7, cooldown: .55, damage: 12, speed: 300, range: 245, color: '#77deff', detail: '在地面留下低傷害潮濕區，踏入敵人會減速。' },
  thorn: { name: '毒霧術', recipe: { wood: 2 }, mana: 8, cooldown: .85, damage: 18, speed: 365, range: 270, color: '#a8e773', detail: '散發毒霧，停留 5 秒；毒性最多疊加 10 層。' },
  blade: { name: '飛刃術', recipe: { metal: 2 }, mana: 9, cooldown: .50, damage: 28, speed: 535, range: 310, color: '#ffde7c', detail: '貫穿敵人並附加流血。' },
  stone: { name: '地刺術', recipe: { earth: 2 }, mana: 11, cooldown: 1.15, damage: 26, speed: 230, range: 240, color: '#e4a887', detail: '範圍內由地下突刺敵人並附加暈眩。' },
  heal: { name: '療癒術', recipe: { water: 1, wood: 1 }, mana: 12, cooldown: 3, healing: 24, color: '#9af6ab', detail: '同時回復生命與仍持有的替身護盾。每次再合成多回復 8 點。' },
}

export const PASSIVES = {
  pride: { name: '傲慢', detail: '裝備法術傷害提高 25%，但承受傷害提高 10%。', condition: '完成 10 場冒險', check: p => p.best >= 10 },
  envy: { name: '嫉妒', detail: '擊殺生命較高的敵人時，額外獲得 25% 法術傷害，持續 8 秒。', condition: '累計擊殺 100 名敵人', check: p => (p.achievements?.kills ?? 0) >= 100 },
  wrath: { name: '暴怒', detail: '生命低於 35% 時，法術傷害提高 40%。', condition: '累計擊殺 50 名敵人', check: p => (p.achievements?.kills ?? 0) >= 50 },
  sloth: { name: '懶惰', detail: '不移動 5 秒後，下次法術冷卻減少 50%。', condition: '完成 5 場冒險', check: p => p.best >= 5 },
  greed: { name: '貪婪', detail: '擊殺金幣額外 +5。', condition: '持有 9999 金幣', check: p => p.gold >= 9999 },
  gluttony: { name: '暴食', detail: '每合成一次法術，提升 2% 傷害（上限 30%）。', condition: '素材數量合計達 100', check: p => Object.values(p.materials ?? {}).reduce((sum, n) => sum + n, 0) >= 100 },
  lust: { name: '色慾', detail: '連續擊中同一敵人時，每次傷害提高 5%，最多 5 次。', condition: '累計擊敗 25 名敵人', check: p => (p.achievements?.kills ?? 0) >= 25 },
  humility: { name: '謙卑', detail: '護盾存在時，法術傷害提高 20%。', condition: '完成 3 場冒險', check: p => p.best >= 3 },
  kindness: { name: '仁慈', detail: '擊殺時回復 1 點生命。', condition: '累計治療 500 點', check: p => (p.achievements?.healing ?? 0) >= 500 },
  chastity: { name: '貞潔', detail: '生命全滿時，冷卻時間減少 20%。', condition: '未受傷完成一場冒險', check: p => (p.achievements?.flawless ?? 0) >= 1 },
  diligence: { name: '勤勉', detail: '施放法術後 3 秒內再施放，傷害提高 10%，冷卻可疊加上限 5 次。', condition: '累計施放 500 次法術', check: p => (p.achievements?.casts ?? 0) >= 500 },
  patience: { name: '忍耐', detail: '蓄力 2 秒後施放，傷害提高 35%。', condition: '承受 1000 點傷害後存活', check: p => (p.achievements?.damageTaken ?? 0) >= 1000 },
  generosity: { name: '慷慨', detail: '素材售價提高 1 金幣。', condition: '累計出售 100 件素材', check: p => (p.achievements?.sold ?? 0) >= 100 },
  temperance: { name: '節制', detail: '魔力低於 30% 時，魔力消耗減少 30%。', condition: '累計使用藥水 50 次', check: p => (p.achievements?.potions ?? 0) >= 50 },
}

export const STATS = {
  strength: ['力量', '法術傷害 +2'],
  vitality: ['體力', '生命上限 +5'],
  agility: ['敏捷', '移速 +4'],
  focus: ['專注', '魔力上限 +4'],
  luck: ['幸運', '額外素材掉落率 +3%'],
  spirit: ['精神', '每秒魔力回復 +0.5'],
}

export const PASSIVE_PRICE = 9999
export const POTIONS = [[.3, 10], [.6, 50], [1, 100]]
export const BASE_DROP_CHANCE = .15
export const SPELL_LEVEL_BONUS = .2
export const GENERAL_BOUNCES = 5

export const FUSIONS = [
  { id: 'inferno_bolt', name: '爆炎魔彈', ingredients: ['bolt', 'fireball'], effect: '爆炎術融合魔法彈成分。' },
  { id: 'tide_bolt', name: '潮濕魔彈', ingredients: ['bolt', 'water'], effect: '潮濕術融合魔法彈成分。' },
  { id: 'venom_bolt', name: '毒霧魔彈', ingredients: ['bolt', 'thorn'], effect: '毒霧術融合魔法彈成分。' },
  { id: 'wind_blade_bolt', name: '飛刃魔彈', ingredients: ['bolt', 'blade'], effect: '飛刃術融合魔法彈成分。' },
  { id: 'earth_bolt', name: '地刺魔彈', ingredients: ['bolt', 'stone'], effect: '地刺術融合魔法彈成分。' },
  { id: 'fire_water', name: '蒸汽術', ingredients: ['fireball', 'water'], effect: '爆炎術與潮濕術融合。' },
  { id: 'fire_thorn', name: '烈毒術', ingredients: ['fireball', 'thorn'], effect: '爆炎術與毒霧術融合。' },
  { id: 'fire_blade', name: '焰刃術', ingredients: ['fireball', 'blade'], effect: '爆炎術與飛刃術融合。' },
  { id: 'fire_stone', name: '熔岩術', ingredients: ['fireball', 'stone'], effect: '爆炎術與地刺術融合。' },
  { id: 'water_thorn', name: '腐蝕潮霧', ingredients: ['water', 'thorn'], effect: '潮濕術與毒霧術融合。' },
  { id: 'water_blade', name: '水刃術', ingredients: ['water', 'blade'], effect: '潮濕術與飛刃術融合。' },
  { id: 'water_stone', name: '泥岩術', ingredients: ['water', 'stone'], effect: '潮濕術與地刺術融合。' },
  { id: 'thorn_blade', name: '毒刃術', ingredients: ['thorn', 'blade'], effect: '毒霧術與飛刃術融合。' },
  { id: 'thorn_stone', name: '毒刺術', ingredients: ['thorn', 'stone'], effect: '毒霧術與地刺術融合。' },
  { id: 'blade_stone', name: '磁岩飛刃', ingredients: ['blade', 'stone'], effect: '飛刃術與地刺術融合。' },
  { id: 'light_ray', name: '光線術', ingredients: ['fireball', 'water', 'thorn', 'blade', 'stone'], effect: '光線特性：可於牆面反射。' },
  { id: 'black_hole', name: '黑洞術', ingredients: ['fireball', 'water', 'thorn', 'blade', 'stone', 'heal'], effect: '吸住範圍內敵人並於結束時爆炸。' },
]

Object.assign(SPELLS, Object.fromEntries(FUSIONS.map((fusion, index) => [fusion.id, {
  name: fusion.name,
  recipe: {},
  mana: 12,
  cooldown: 0.65 + (index % 3) * .1,
  damage: 38 + (index % 5) * 3,
  speed: 360,
  range: 280,
  color: '#d8b4fe',
  detail: `${fusion.effect}保留魔法彈的基礎強化特性。`,
  fusion: fusion.id,
}])))

export const isAttackSpell = id => Object.hasOwn(SPELLS, id) && id !== 'heal'
export const spellDamage = (id, level = 1) => SPELLS[id].damage * (1 + SPELL_LEVEL_BONUS * (level - 1))

export function canCraft(progress, player, id) {
  const spell = Object.hasOwn(SPELLS, id) && SPELLS[id]
  if (!spell || spell.fusion) return false
  return spell && Object.entries(spell.recipe).every(([element, count]) => progress.materials[element] >= count)
}

export function craft(progress, player, id) {
  if (SPELLS[id]?.fusion) return false
  if (!canCraft(progress, player, id)) return false
  for (const [element, count] of Object.entries(SPELLS[id].recipe)) progress.materials[element] -= count
  player.spells[id] = (player.spells[id] || 0) + 1
  const emptySlot = player.slots.indexOf(null)
  if (emptySlot !== -1 && !player.slots.includes(id)) player.slots[emptySlot] = id
  return true
}

export const FUSION_RECIPE_PRICE = 500

export function buyFusionRecipe(progress, id) {
  const fusion = FUSIONS.find(recipe => recipe.id === id)
  if (!fusion || progress.gold < FUSION_RECIPE_PRICE || progress.recipes.includes(id)) return false
  progress.gold -= FUSION_RECIPE_PRICE
  progress.recipes.push(id)
  return true
}

export function canCraftFusion(progress, player, id) {
  const fusion = FUSIONS.find(recipe => recipe.id === id)
  return Boolean(fusion && progress.recipes.includes(id)
    && fusion.ingredients.every(ingredient => (player.spells[ingredient] ?? 0) > 0))
}

export function craftFusion(progress, player, id) {
  if (!canCraftFusion(progress, player, id)) return false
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
  const passive = Object.hasOwn(PASSIVES, id) && PASSIVES[id]
  if (!passive || progress.gold < PASSIVE_PRICE || progress.passives.includes(id) || !passive.check(progress)) return false
  progress.gold -= PASSIVE_PRICE
  progress.passives.push(id)
  return true
}

export function equipPassive(progress, player, id) {
  if (!id) {
    player.passive = null
    return true
  }
  if (!Object.hasOwn(PASSIVES, id) || !progress.passives.includes(id)) return false
  player.passive = { id }
  return true
}
