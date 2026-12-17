import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { aim, cast, manaCost, updateProjectiles } from '../src/combat.js'
import { BURN_DPS, ENEMY_TYPES, updateEnemies } from '../src/enemies.js'
import { enterBattle, fixedClock, INTERMISSION, newAdventure, stepAdventure, STEP } from '../src/gameState.js'
import { activeRoom, DIST, EGG, ENTRANCE, EXIT, HUB_PORTAL, HUB_SPAWN, isFree, NORMAL_ROOMS, ROOMS, wallImpact } from '../src/map.js'
import { allocatePoint, buyPotion, createPlayer, damagePlayer, earnXp, grantDecoy, heal, maxHp, maxMana, previewPotion, tickPlayer, xpNeeded } from '../src/player.js'
import { addMaterial, buyPassive, canCraft, craft, equipPassive, GENERAL_BOUNCES, isAttackSpell, PASSIVES, sellMaterial, SPELL_LEVEL_BONUS, spellDamage, SPELLS } from '../src/skills.js'
import { createProgress, LEGACY_KEY, readSave, SAVE_KEY, VERSION, writeSave } from '../src/storage.js'
import { pilot, seededRandom } from './pilot.js'

const random = () => .02
const tick = (run, progress, input = {}) => stepAdventure(run, progress, input, random)
const fresh = () => [newAdventure(random), createProgress()]
const freshCombat = () => {
  const [run, progress] = fresh()
  enterBattle(run)
  return [run, progress]
}
const killWave = (run, progress) => {
  for (const enemy of run.enemies) enemy.hp = 0
  return tick(run, progress)
}
const moveTo = (run, point) => Object.assign(run.player, point)

function advanceWave(run, progress) {
  for (let i = 0; i < INTERMISSION / STEP; i++) tick(run, progress)
}

function clearRoom(run, progress) {
  killWave(run, progress)
  advanceWave(run, progress)
  killWave(run, progress)
}

test('new adventure starts in hub and entering HUB_PORTAL starts room 0 wave 1', () => {
  const [run, progress] = fresh()
  assert.equal(run.phase, 'hub')
  assert.equal(run.wave, 0)
  assert.equal(run.roomIndex, 0)
  assert.equal(run.completed, 0)
  assert.deepEqual(run.enemies, [])
  assert.equal(run.egg, null)
  assert.equal(run.sprouts, null)
  assert.equal(run.towerOutcome, null)
  assert.equal(run.result, null)
  assert.equal(run.ending, null)
  assert.equal(activeRoom(run).id, 'hub')
  assert.deepEqual({ x: run.player.x, y: run.player.y }, HUB_SPAWN)
  tick(run, progress)
  assert.equal(run.phase, 'hub')
  assert.equal(run.wave, 0)

  const input = { destination: { ...HUB_PORTAL } }
  moveTo(run, HUB_PORTAL)
  const events = tick(run, progress, input)
  assert.ok(events.some(event => event.kind === 'enter'))
  assert.equal(input.destination, null)
  assert.equal(run.phase, 'combat')
  assert.equal(run.roomIndex, 0)
  assert.equal(run.wave, 1)
  assert.equal(run.enemies.length, 5)
  assert.deepEqual({ x: run.player.x, y: run.player.y }, ENTRANCE)
})

test('five unique rooms, ten waves, spaced spawns and one atomic clear reward', () => {
  for (const seed of [39, 19, 31]) {
    const run = newAdventure(seededRandom(seed))
    assert.deepEqual(run.route.filter(id => id !== 'tower').sort(), [...NORMAL_ROOMS].sort())
    assert.ok([1, 2, 3].includes(run.route.indexOf('tower')))
    enterBattle(run)
    const progress = createProgress()
    for (let n = 1; n <= 10; n++) {
      assert.equal(run.wave, n)
      assert.equal(run.enemies.length, 4 + n)
      for (const enemy of run.enemies) {
        assert.ok(DIST(enemy, run.player) > 52)
        assert.equal(enemy.hp, ENEMY_TYPES[enemy.type].hp * (1 + .12 * (n - 1)))
        assert.equal(enemy.damage, ENEMY_TYPES[enemy.type].damage * (1 + .12 * (n - 1)))
        assert.equal(enemy.stun, 0)
        assert.equal(enemy.burn, 0)
      }
      const gold = progress.gold
      killWave(run, progress)
      assert.equal(progress.best, n)
      assert.equal(progress.gold - gold, (4 + n) * 10 + 25)
      if (n === 10) break
      if (n % 2) {
        for (let i = 0; i < 89; i++) tick(run, progress)
        assert.equal(run.wave, n)
        assert.equal(run.enemies.length, 0)
        tick(run, progress)
      } else {
        assert.equal(run.phase, 'cleared')
        assert.equal(run.roomIndex, n / 2 - 1)
        tick(run, progress)
        assert.equal(run.roomIndex, n / 2 - 1)
        moveTo(run, EXIT)
        tick(run, progress)
      }
    }
    assert.equal(run.result, 'victory')
    assert.equal(run.ending, 'guardian')
  }
})

test('three in-room sprouts spawn in cleared rooms 1-4, stay free of walls/gates, and allow single pickup while exit remains open', () => {
  for (const room of Object.values(ROOMS)) {
    if (room.id === 'hub') continue
    assert.ok(room.sproutSpots.length >= 3, room.id)
    for (const spot of room.sproutSpots) {
      assert.ok(isFree(room, spot.x, spot.y, 8), room.id)
      assert.ok(DIST(spot, EXIT) >= 48, room.id)
      if (room.id === 'tower') assert.ok(DIST(spot, EGG) >= 42)
    }
  }

  const [run, progress] = freshCombat()
  for (let roomIndex = 0; roomIndex < 4; roomIndex++) {
    clearRoom(run, progress)
    const room = activeRoom(run)
    assert.equal(run.phase, 'cleared')
    assert.equal(run.roomIndex, roomIndex)
    assert.equal(run.sprouts.length, 3)
    for (const sprout of run.sprouts) {
      assert.ok(isFree(room, sprout.x, sprout.y, 8))
      assert.ok(DIST(sprout, EXIT) >= 48)
      if (room.id === 'tower') assert.ok(DIST(sprout, EGG) >= 42)
      assert.equal(sprout.taken, false)
    }
    if (roomIndex === 0) {
      const before = { ...progress.materials }
      for (const sprout of run.sprouts) {
        moveTo(run, { x: sprout.x, y: sprout.y })
        tick(run, progress)
        tick(run, progress)
        assert.equal(sprout.taken, true)
      }
      const gained = Object.keys(before).reduce((sum, key) => sum + progress.materials[key] - before[key], 0)
      assert.equal(gained, 3)
      assert.deepEqual([run.phase, run.roomIndex, run.completed], ['cleared', 0, 2])
    }
    moveTo(run, EXIT)
    tick(run, progress)
    assert.equal(run.roomIndex, roomIndex + 1)
    assert.equal(run.sprouts, null)
  }
})

test('the egg survives hit 99, breaks at 100, persists towerOutcome and determines the victory ending', () => {
  const [run, progress] = freshCombat()
  clearRoom(run, progress)
  moveTo(run, EXIT)
  tick(run, progress)
  assert.equal(activeRoom(run).id, 'tower')
  const attacker = run.enemies.find(enemy => enemy.attacksEgg)
  run.enemies = [attacker]
  run.egg.hits = 98
  Object.assign(attacker, { x: EGG.x + 15, y: EGG.y })
  tick(run, progress)
  assert.equal(run.egg.hits, 99)
  assert.equal(run.towerOutcome, null)
  killWave(run, progress)
  advanceWave(run, progress)
  assert.equal(run.egg.hits, 99)
  const next = run.enemies.find(enemy => enemy.attacksEgg)
  run.enemies = [next]
  Object.assign(next, { x: EGG.x + 15, y: EGG.y })
  tick(run, progress)
  assert.equal(run.egg.hits, 100)
  assert.equal(run.towerOutcome, 'broken')
  Object.assign(next, { x: run.player.x + 12, y: run.player.y, attack: 0 })
  const hp = run.player.hp
  tick(run, progress)
  assert.ok(run.player.hp < hp)
  killWave(run, progress)
  assert.equal(run.phase, 'cleared')
  assert.equal(run.player.decoy, false)
  assert.equal(run.completed, 4)
  assert.equal(run.towerOutcome, 'broken')

  for (let roomIndex = 2; roomIndex <= 4; roomIndex++) {
    moveTo(run, EXIT)
    tick(run, progress)
    assert.equal(run.egg, null)
    assert.equal(run.towerOutcome, 'broken')
    clearRoom(run, progress)
  }
  assert.equal(run.result, 'victory')
  assert.equal(run.ending, 'broken')

  const [savedRun, savedProgress] = freshCombat()
  clearRoom(savedRun, savedProgress)
  moveTo(savedRun, EXIT)
  tick(savedRun, savedProgress)
  savedRun.egg.hits = 99
  clearRoom(savedRun, savedProgress)
  assert.equal(savedRun.towerOutcome, 'survived')
  assert.equal(savedRun.player.decoy, true)
  for (let roomIndex = 2; roomIndex <= 4; roomIndex++) {
    moveTo(savedRun, EXIT)
    tick(savedRun, savedProgress)
    assert.equal(savedRun.towerOutcome, 'survived')
    clearRoom(savedRun, savedProgress)
  }
  assert.equal(savedRun.result, 'victory')
  assert.equal(savedRun.ending, 'guardian')
})

test('shield absorbs overflow, revives once, and lethal death resets run to hub while preserving progress', () => {
  const [run, progress] = freshCombat()
  const p = run.player
  grantDecoy(p)
  assert.equal(p.shield, maxHp(p))
  damagePlayer(p, 105)
  assert.deepEqual([p.shield, p.hp], [0, 95])
  heal(p, 15)
  assert.deepEqual([p.shield, p.hp], [15, 100])
  damagePlayer(p, 16)
  p.mana = 0
  damagePlayer(p, 999)
  const x = p.x
  tick(run, progress)
  assert.deepEqual([p.x, p.shield, p.hp, p.mana, p.decoy], [x, 0, maxHp(p), maxMana(p), false])

  p.level = 4
  p.xp = 12
  p.points = 1
  p.stats.strength = 3
  p.spells = { bolt: 2, fireball: 1 }
  p.slots = ['bolt', 'fireball', null, null]
  progress.gold = 500
  progress.materials.fire = 3
  progress.passives = ['split']
  progress.best = 4
  progress.keys.up = 'KeyU'
  progress.autoAllocate = { enabled: true, order: ['strength'], index: 0 }
  assert.ok(equipPassive(progress, p, 'split', 'bolt'))

  damagePlayer(p, 999)
  const input = { destination: { ...EXIT } }
  const events = tick(run, progress, input)
  assert.ok(events.some(event => event.kind === 'death' && event.text === '生命歸零，已回歸初始地圖'))
  assert.equal(input.destination, null)
  assert.equal(run.phase, 'hub')
  assert.equal(run.wave, 0)
  assert.equal(run.roomIndex, 0)
  assert.equal(run.completed, 0)
  assert.equal(run.result, null)
  assert.equal(run.ending, null)
  assert.deepEqual(run.enemies, [])
  assert.equal(run.egg, null)
  assert.equal(run.sprouts, null)
  assert.equal(run.towerOutcome, null)
  assert.deepEqual({ x: run.player.x, y: run.player.y }, HUB_SPAWN)
  assert.equal(run.player.level, 1)
  assert.equal(run.player.xp, 0)
  assert.equal(run.player.points, 0)
  assert.equal(run.player.stats.strength, 0)
  assert.deepEqual(run.player.spells, { bolt: 1 })
  assert.deepEqual(run.player.slots, ['bolt', null, null, null])
  assert.equal(run.player.passive, null)
  assert.equal(run.player.shield, 0)
  assert.equal(run.player.decoy, false)
  assert.equal(run.player.hp, 100)
  assert.equal(run.player.mana, 60)

  assert.equal(progress.gold, 500)
  assert.equal(progress.materials.fire, 3)
  assert.deepEqual(progress.passives, ['split'])
  assert.equal(progress.best, 4)
  assert.equal(progress.keys.up, 'KeyU')
  assert.deepEqual(progress.autoAllocate, { enabled: true, order: ['strength'], index: 0 })
})

test('same-step death takes precedence over last enemy and wave reward and returns to hub', () => {
  const [run, progress] = freshCombat()
  run.route = ['library', 'tower', 'observatory', 'elements', 'altar']
  run.roomIndex = 4
  run.wave = 10
  run.completed = progress.best = 9
  const enemy = { ...run.enemies[0], id: 1000, x: 130, y: 136, hp: 1, attacksEgg: false, stun: 0, burn: 0 }
  run.enemies = [enemy]
  Object.assign(run.player, { x: 119, y: 136, hp: 1 })
  const events = tick(run, progress, { slots: [0] })
  assert.ok(events.some(event => event.kind === 'death'))
  assert.equal(run.phase, 'hub')
  assert.equal(run.wave, 0)
  assert.equal(run.result, null)
  assert.equal(run.ending, null)
  assert.equal(run.completed, 0)
  assert.equal(run.enemies.length, 0)
  assert.equal(progress.best, 9)
  assert.equal(progress.gold, 10)
})

test('auto-allocate respects toggle, cycles stat order, persists index and handles empty order', () => {
  const p = createPlayer()
  const auto = { enabled: false, order: ['strength'], index: 0 }
  assert.deepEqual(earnXp(p, xpNeeded(p), auto), { gained: 1, allocated: [] })
  assert.equal(p.points, 1)
  assert.equal(p.stats.strength, 0)

  auto.enabled = true
  const twoLevels = xpNeeded(p) + (xpNeeded(p) + 15)
  assert.deepEqual(earnXp(p, twoLevels, auto), { gained: 2, allocated: ['strength', 'strength'] })
  assert.equal(p.stats.strength, 2)
  assert.equal(p.points, 1)
  assert.equal(auto.index, 0)

  const cyclePlayer = createPlayer()
  const cycle = { enabled: true, order: ['strength', 'spirit', 'vitality'], index: 0 }
  assert.deepEqual(earnXp(cyclePlayer, 30 + 45, cycle), { gained: 2, allocated: ['strength', 'spirit'] })
  assert.equal(cycle.index, 2)
  assert.deepEqual(earnXp(cyclePlayer, 60 + 75, cycle), { gained: 2, allocated: ['vitality', 'strength'] })
  assert.equal(cycle.index, 1)
  assert.equal(cyclePlayer.stats.strength, 2)
  assert.equal(cyclePlayer.stats.spirit, 1)
  assert.equal(cyclePlayer.stats.vitality, 1)

  cycle.enabled = false
  assert.deepEqual(earnXp(cyclePlayer, xpNeeded(cyclePlayer), cycle), { gained: 1, allocated: [] })
  assert.equal(cyclePlayer.points, 1)
  assert.equal(cycle.index, 1)

  const empty = { enabled: true, order: [], index: 0 }
  assert.deepEqual(earnXp(cyclePlayer, xpNeeded(cyclePlayer), empty), { gained: 1, allocated: [] })
  assert.equal(cyclePlayer.points, 2)
})

test('aim picks angle, then distance, with line of sight, range and facing', () => {
  const p = { x: 80, y: 56, fx: 1, fy: 0 }
  const within = { x: 90, y: 83, hp: 30 }
  const blocked = { x: 190, y: 56, hp: 30 }
  const behind = { x: 73, y: 56, hp: 30 }
  assert.equal(aim(ROOMS.library, p, [behind, blocked, within], 250), within)
  assert.equal(aim(ROOMS.library, p, [blocked, behind, within], 20), null)
  const near = { x: 135, y: 136, hp: 10 }
  const far = { x: 160, y: 136, hp: 10 }
  const angled = { x: 114, y: 137, hp: 10 }
  assert.equal(aim(ROOMS.library, { x: 110, y: 136, fx: 1, fy: 0 }, [far, angled, near], 250), near)
})

test('general passives expose 4 entries, bind to a single attack spell, and reject heal or unowned entries', () => {
  assert.deepEqual(Object.keys(PASSIVES).sort(), ['bounce', 'homing', 'orbit', 'split'])
  assert.equal(GENERAL_BOUNCES, 5)
  const [run, progress] = freshCombat()
  const p = run.player
  progress.gold = 5000
  for (const legacy of ['power', 'armor', 'poison', 'haste', 'economy']) {
    assert.equal(buyPassive(progress, legacy), false)
  }
  assert.equal(equipPassive(progress, p, 'split', 'bolt'), false)
  assert.equal(buyPassive(progress, 'split'), true)
  progress.materials.water = 1
  progress.materials.wood = 1
  assert.equal(craft(progress, p, 'heal'), true)
  assert.equal(equipPassive(progress, p, 'split', 'heal'), false)
  assert.equal(equipPassive(progress, p, 'split', 'fireball'), false)
  assert.equal(p.passive, null)

  assert.equal(equipPassive(progress, p, 'split', 'bolt'), true)
  assert.deepEqual(p.passive, { id: 'split', spell: 'bolt' })
  run.enemies = []
  assert.equal(cast(run, ROOMS.hub, 0, []), true)
  assert.equal(run.projectiles.length, 3)

  progress.materials.fire = 2
  assert.equal(craft(progress, p, 'fireball'), true)
  const fireballSlot = p.slots.indexOf('fireball')
  p.attackCooldown = 0
  run.projectiles = []
  assert.equal(cast(run, ROOMS.hub, fireballSlot, []), true)
  assert.equal(run.projectiles.length, 1)

  assert.equal(equipPassive(progress, p, null, null), true)
  assert.equal(p.passive, null)
})

test('walls stop swept projectiles, bounce shares 5 ricochets across enemies and walls, bounceEnemies false hits walls only, and orbit respects timer', () => {
  const [run, progress] = freshCombat()
  const room = ROOMS.hub
  run.enemies = []
  Object.assign(run.player, { x: 30, y: 136, fx: -1, fy: 0 })
  cast(run, room, 0, [])
  for (let i = 0; i < 4; i++) updateProjectiles(run, room, STEP, [])
  assert.equal(run.projectiles.length, 0)

  progress.passives = ['bounce', 'orbit']
  run.player.attackCooldown = 0
  equipPassive(progress, run.player, 'bounce', 'bolt')
  cast(run, room, 0, [])
  const straight = run.projectiles[0]
  assert.equal(straight.bounces, GENERAL_BOUNCES)
  assert.equal(straight.bounceEnemies, true)
  straight.vx = -120_000
  updateProjectiles(run, room, STEP, [])
  assert.equal(straight.bounces, 0)
  assert.ok(straight.vx > 0)
  updateProjectiles(run, room, STEP, [])
  assert.equal(run.projectiles.length, 0)

  Object.assign(run.player, { x: 60, y: 60, fx: 1, fy: 0, attackCooldown: 0, mana: 60 })
  const first = { x: 90, y: 60, id: 1, radius: 6, hp: 1, stun: 0, burn: 0 }
  const second = { x: 90, y: 100, id: 2, radius: 6, hp: 1, stun: 0, burn: 0 }
  run.enemies = [first, second]
  cast(run, room, 0, [])
  const ricochet = run.projectiles[0]
  assert.equal(ricochet.bounces, 5)
  for (let i = 0; i < 20 && first.hp > 0; i++) updateProjectiles(run, room, STEP, [])
  assert.ok(first.hp <= 0)
  assert.ok(second.hp > 0)
  assert.equal(ricochet.bounces, 4)
  for (let i = 0; i < 20 && second.hp > 0; i++) updateProjectiles(run, room, STEP, [])
  assert.ok(second.hp <= 0)
  assert.equal(ricochet.bounces, 3)
  assert.equal(run.projectiles.length, 1)
  const wallEvents = []
  for (let i = 0; i < 40 && !wallEvents.some(event => event.kind === 'wall'); i++) {
    updateProjectiles(run, room, STEP, wallEvents)
  }
  assert.ok(wallEvents.some(event => event.kind === 'wall'))
  assert.equal(ricochet.bounces, 2)

  run.projectiles = []
  const target = { x: 90, y: 60, id: 3, radius: 6, hp: 100, stun: 0, burn: 0 }
  run.enemies = [target]
  run.player.attackCooldown = 0
  cast(run, room, 0, [])
  const wallOnly = run.projectiles[0]
  wallOnly.bounces = 2
  wallOnly.bounceEnemies = false
  for (let i = 0; i < 20 && target.hp === 100; i++) updateProjectiles(run, room, STEP, [])
  assert.ok(target.hp < 100)
  assert.equal(run.projectiles.length, 0)

  run.enemies = []
  Object.assign(run.player, { x: 30, y: 136, fx: -1, fy: 0, attackCooldown: 0 })
  cast(run, room, 0, [])
  const wallBounce = run.projectiles[0]
  wallBounce.bounces = 2
  wallBounce.bounceEnemies = false
  for (let i = 0; i < 10 && wallBounce.vx < 0; i++) updateProjectiles(run, room, STEP, [])
  assert.equal(run.projectiles.length, 1)
  assert.ok(wallBounce.vx > 0)
  assert.equal(wallBounce.bounces, 1)

  run.projectiles = []
  run.player.attackCooldown = 0
  equipPassive(progress, run.player, 'orbit', 'bolt')
  cast(run, room, 0, [])
  const orbit = run.projectiles[0]
  orbit.bounces = 1
  for (let i = 0; i < 7 && orbit.turn === 1; i++) updateProjectiles(run, room, STEP, [])
  assert.equal(orbit.turn, -1)
  assert.equal(orbit.bounces, 0)

  run.player.attackCooldown = 0
  run.player.x = 84
  run.projectiles = []
  const enemy = { x: 84, y: 136, radius: 80, hp: 200, id: 12, stun: 0, burn: 0 }
  run.enemies = [enemy]
  cast(run, room, 0, [])
  for (let i = 0; i < 30; i++) {
    run.time = i * STEP
    updateProjectiles(run, room, STEP, [])
  }
  assert.equal(enemy.hp, 180)
  run.time = .5
  updateProjectiles(run, room, STEP, [])
  assert.equal(enemy.hp, 160)
})

test('homing keeps a single target and falls straight when that enemy dies', () => {
  const [run, progress] = freshCombat()
  const target = { x: 180, y: 136, hp: 50, id: 1, radius: 6, stun: 0, burn: 0 }
  const other = { x: 148, y: 152, hp: 50, id: 2, radius: 6, stun: 0, burn: 0 }
  run.enemies = [target, other]
  progress.passives = ['homing']
  equipPassive(progress, run.player, 'homing', 'bolt')
  cast(run, ROOMS.hub, 0, [])
  const shot = run.projectiles[0]
  assert.equal(shot.target, 1)
  target.y -= 20
  updateProjectiles(run, ROOMS.hub, STEP, [])
  assert.ok(shot.vy < 0)
  const vector = [shot.vx, shot.vy]
  target.hp = 0
  updateProjectiles(run, ROOMS.hub, STEP, [])
  assert.deepEqual([shot.target, shot.vx, shot.vy], [null, ...vector])
})

test('enemy stun pauses movement and attack while poison and burn tick and persist in saves', () => {
  assert.equal(BURN_DPS, 4)
  const [run, progress] = freshCombat()
  const p = run.player
  const melee = {
    ...run.enemies[0], id: 901, x: p.x + 12, y: p.y, attack: 0,
    hp: 50, maxHp: 50, stun: .2, poison: 1, burn: 1, slow: 0, hurt: 0,
  }
  const runner = {
    ...run.enemies[0], id: 902, x: p.x + 80, y: p.y, attack: 0,
    hp: 50, maxHp: 50, stun: .2, poison: 0, burn: 1, slow: 0, hurt: 0,
  }
  run.enemies = [melee, runner]

  const data = new Map()
  const store = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  assert.ok(writeSave(store, progress, run))
  const loaded = readSave(store).adventure
  assert.deepEqual(loaded.enemies.map(enemy => [enemy.stun, enemy.burn]), [[.2, 1], [.2, 1]])

  const meleeX = melee.x
  const runnerX = runner.x
  updateEnemies(run, activeRoom(run), STEP)
  assert.equal(p.hp, 100)
  assert.equal(melee.x, meleeX)
  assert.equal(runner.x, runnerX)
  assert.ok(Math.abs((50 - melee.hp) - (3 + BURN_DPS) * STEP) < 1e-6)
  assert.ok(Math.abs((50 - runner.hp) - BURN_DPS * STEP) < 1e-6)
  assert.ok(melee.stun < .2 && melee.stun > 0)

  for (let i = 0; i < 15; i++) updateEnemies(run, activeRoom(run), STEP)
  assert.equal(melee.stun, 0)
  assert.ok(p.hp < 100)
  assert.ok(runner.x < runnerX)
})

test('enemy routes around a blocked aisle without crossing walls', () => {
  const [run] = freshCombat()
  moveTo(run, { x: 187, y: 56 })
  const enemy = { ...run.enemies[0], x: 78, y: 55, radius: 6 }
  run.enemies = [enemy]
  assert.ok(wallImpact(ROOMS.library, enemy.x, enemy.y, run.player.x - enemy.x, run.player.y - enemy.y))
  for (let i = 0; i < 270; i++) updateEnemies(run, ROOMS.library, STEP)
  assert.ok(enemy.x > 155)
})

test('repeated crafting upgrades attack spells by 20% and heal by 8, and persistent progress survives reset', () => {
  assert.equal(SPELL_LEVEL_BONUS, .2)
  assert.equal(isAttackSpell('bolt'), true)
  assert.equal(isAttackSpell('fireball'), true)
  assert.equal(isAttackSpell('heal'), false)
  assert.equal(isAttackSpell('missing'), false)
  assert.deepEqual([spellDamage('bolt', 1), spellDamage('bolt', 2), spellDamage('bolt', 3)], [20, 24, 28])

  const progress = createProgress()
  const p = createPlayer()
  progress.materials.metal = 2
  progress.materials.water = 2
  assert.equal(canCraft(progress, p, 'bolt'), true)
  assert.equal(craft(progress, p, 'bolt'), true)
  assert.equal(p.spells.bolt, 2)
  assert.equal(craft(progress, p, 'bolt'), true)
  assert.equal(p.spells.bolt, 3)
  assert.equal(progress.materials.metal, 0)
  assert.equal(progress.materials.water, 0)
  assert.equal(canCraft(progress, p, 'bolt'), false)

  const [run] = freshCombat()
  run.player.spells.bolt = 3
  run.player.stats.strength = 2
  cast(run, activeRoom(run), 0, [])
  assert.equal(run.projectiles[0].damage, 32)

  progress.materials.fire = 4
  assert.equal(craft(progress, p, 'fireball'), true)
  assert.equal(craft(progress, p, 'fireball'), true)
  assert.equal(p.spells.fireball, 2)

  progress.materials.water = 2
  assert.equal(craft(progress, p, 'heal'), false)
  assert.equal(progress.materials.water, 2)
  progress.materials.wood = 2
  assert.equal(craft(progress, p, 'heal'), true)
  const healSlot = p.slots.indexOf('heal')
  run.player.spells.heal = 1
  run.player.slots[1] = 'heal'
  run.player.hp = 40
  cast(run, activeRoom(run), 1, [])
  assert.equal(run.player.hp, 64)
  assert.equal(craft(progress, p, 'heal'), true)
  assert.equal(p.spells.heal, 2)
  assert.ok(healSlot >= 0)
  run.player.spells.heal = 2
  run.player.healCooldown = 0
  run.player.hp = 40
  cast(run, activeRoom(run), 1, [])
  assert.equal(run.player.hp, 72)

  progress.materials.metal = 999
  addMaterial(progress, 'metal')
  assert.equal(progress.materials.metal, 999)
  assert.equal(sellMaterial(progress, 'metal'), true)
  assert.equal(progress.materials.metal, 998)
  progress.gold = 1200
  assert.equal(buyPassive(progress, 'bounce'), true)
  assert.equal(buyPotion(progress, p, 'hp', 1), false)
  p.hp = 65
  assert.equal(buyPotion(progress, p, 'hp', 1), true)
  assert.equal(p.hp, 100)
  const next = newAdventure(random)
  assert.deepEqual(next.player.spells, { bolt: 1 })
  assert.equal(next.player.passive, null)
  assert.deepEqual(progress.passives, ['bounce'])
  assert.equal(progress.gold, 150)
})

test('mana potion previews respect caps and funds and leave a player without a decoy unshielded', () => {
  const progress = createProgress()
  const player = createPlayer()
  player.mana = 52.25
  const preview = previewPotion(progress, player, 'mana', 0)
  assert.equal(preview.after - player.mana, 7.75)
  assert.equal(preview.affordable, false)
  assert.equal(buyPotion(progress, player, 'mana', 0), false)
  assert.equal(player.mana, 52.25)
  progress.gold = 20
  assert.ok(buyPotion(progress, player, 'mana', 0))
  assert.equal(player.mana, preview.after)
  assert.equal(buyPotion(progress, player, 'mana', 0), false)
  player.hp = 65
  assert.ok(buyPotion(progress, player, 'hp', 0))
  assert.equal(player.hp, 95)
  assert.equal(player.shield, 0)
  assert.equal(progress.gold, 0)
})

test('cast tracks attackCooldownMax and healCooldownMax and clears them when cooldown finishes', () => {
  const [run] = freshCombat()
  const p = run.player
  p.spells.heal = 1
  p.slots[1] = 'heal'
  assert.equal(manaCost(p, 'bolt'), SPELLS.bolt.mana)
  assert.equal(cast(run, activeRoom(run), 0, []), true)
  assert.equal(p.attackCooldown, SPELLS.bolt.cooldown)
  assert.equal(p.attackCooldownMax, SPELLS.bolt.cooldown)
  tickPlayer(p, STEP)
  assert.ok(p.attackCooldown < SPELLS.bolt.cooldown && p.attackCooldown > 0)
  assert.equal(p.attackCooldownMax, SPELLS.bolt.cooldown)
  tickPlayer(p, SPELLS.bolt.cooldown)
  assert.deepEqual([p.attackCooldown, p.attackCooldownMax], [0, 0])

  assert.equal(cast(run, activeRoom(run), 1, []), true)
  assert.equal(p.healCooldown, SPELLS.heal.cooldown)
  assert.equal(p.healCooldownMax, SPELLS.heal.cooldown)
  tickPlayer(p, .5)
  assert.ok(p.healCooldown < SPELLS.heal.cooldown && p.healCooldown > 0)
  assert.equal(p.healCooldownMax, SPELLS.heal.cooldown)
  tickPlayer(p, SPELLS.heal.cooldown)
  assert.deepEqual([p.healCooldown, p.healCooldownMax], [0, 0])
})

test('v2 snapshot round-trips, legacy imports coins, v1 migrates cleanly, and unknown version preserves storage', async () => {
  const data = new Map()
  const store = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const legacy = JSON.stringify({ player: { gold: 820, hp: 22 }, best: 8 })
  data.set(LEGACY_KEY, legacy)
  const migrated = readSave(store)
  assert.equal(migrated.progress.gold, 820)
  assert.equal(migrated.progress.best, 0)
  assert.equal(migrated.adventure, null)
  assert.deepEqual(migrated.progress.recipes, [])
  assert.deepEqual(migrated.progress.talents, [])
  assert.deepEqual(migrated.progress.talentStats, {})
  assert.deepEqual(migrated.progress.autoAllocate, { enabled: false, order: [], index: 0 })

  const hubRun = newAdventure(random)
  assert.ok(writeSave(store, migrated.progress, hubRun))
  assert.equal(JSON.parse(data.get(SAVE_KEY)).version, VERSION)
  assert.deepEqual(readSave(store).adventure, hubRun)
  assert.equal(data.get(LEGACY_KEY), legacy)

  const [combatRun, progress] = freshCombat()
  progress.passives = ['bounce']
  progress.autoAllocate = { enabled: true, order: ['strength', 'spirit'], index: 1 }
  equipPassive(progress, combatRun.player, 'bounce', 'bolt')
  combatRun.enemies[0].stun = .4
  combatRun.enemies[0].burn = 1.5
  cast(combatRun, activeRoom(combatRun), 0, [])
  assert.ok(writeSave(store, progress, combatRun))
  const combatLoaded = readSave(store)
  assert.equal(combatLoaded.error, null)
  assert.deepEqual(combatLoaded.adventure, combatRun)
  assert.deepEqual(combatLoaded.progress, progress)

  clearRoom(combatRun, progress)
  moveTo(combatRun, EXIT)
  tick(combatRun, progress)
  clearRoom(combatRun, progress)
  combatRun.sprouts[0].taken = true
  assert.ok(writeSave(store, progress, combatRun))
  const clearedLoaded = readSave(store)
  assert.equal(clearedLoaded.error, null)
  assert.equal(clearedLoaded.adventure.towerOutcome, 'survived')
  assert.deepEqual(clearedLoaded.adventure.sprouts, combatRun.sprouts)

  const fixtureText = await readFile(new URL('./fixtures/pre-polish-v1.json', import.meta.url), 'utf8')
  const v1Fixture = JSON.parse(fixtureText)
  data.set(SAVE_KEY, fixtureText)
  const fromFixture = readSave(store)
  assert.equal(fromFixture.error, null)
  assert.equal(fromFixture.progress.gold, v1Fixture.progress.gold)
  assert.equal(fromFixture.progress.best, v1Fixture.progress.best)
  assert.deepEqual(fromFixture.progress.materials, v1Fixture.progress.materials)
  assert.deepEqual(fromFixture.progress.keys, v1Fixture.progress.keys)
  assert.deepEqual(fromFixture.progress.passives, [])
  assert.deepEqual(fromFixture.progress.autoAllocate, { enabled: false, order: [], index: 0 })
  assert.equal(fromFixture.adventure.roomIndex, 1)
  assert.equal(fromFixture.adventure.wave, 3)
  assert.equal(fromFixture.adventure.egg.hits, 0)
  assert.equal(fromFixture.adventure.towerOutcome, null)
  assert.equal(fromFixture.adventure.sprouts, null)
  assert.equal(fromFixture.adventure.ending, null)
  assert.equal(Object.hasOwn(fromFixture.adventure, 'safe'), false)
  assert.equal(Object.hasOwn(fromFixture.adventure, 'grove'), false)
  assert.equal(fromFixture.adventure.player.passive, null)
  assert.equal(fromFixture.adventure.player.talent, null)
  assert.equal(Object.hasOwn(fromFixture.adventure.player, 'passives'), false)
  assert.equal(fromFixture.adventure.player.attackCooldownMax, 0)
  assert.equal(fromFixture.adventure.player.healCooldownMax, 0)
  assert.ok(fromFixture.adventure.enemies.every(enemy => enemy.stun === 0 && enemy.burn === 0))

  const v1Cleared = structuredClone(v1Fixture)
  v1Cleared.progress.passives = ['power', 'split', 'armor']
  v1Cleared.adventure.roomIndex = 2
  v1Cleared.adventure.wave = 6
  v1Cleared.adventure.completed = 6
  v1Cleared.adventure.phase = 'cleared'
  v1Cleared.adventure.egg = null
  v1Cleared.adventure.enemies = []
  v1Cleared.adventure.safe = true
  v1Cleared.adventure.player.x = 200
  v1Cleared.adventure.player.y = 120
  v1Cleared.adventure.player.decoy = false
  v1Cleared.adventure.player.passives = ['split', 'power', null]
  v1Cleared.adventure.player.attackCooldown = .2
  v1Cleared.adventure.grove = {
    visited: true,
    points: [
      { x: 100, y: 100, element: 'fire', taken: true },
      { x: 140, y: 100, element: 'water', taken: false },
      { x: 180, y: 100, element: 'wood', taken: false },
    ],
  }
  v1Cleared.adventure.projectiles = [{
    x: 90, y: 136, vx: 340, vy: 0, id: 'bolt', damage: 20, life: .5,
    orbit: false, angle: 0, turn: 1, radius: 0, target: null, steerDelay: 0,
    bounces: 2, toxic: true, pierce: 1, hits: {},
  }]
  data.set(SAVE_KEY, JSON.stringify(v1Cleared))
  const fromCleared = readSave(store)
  assert.equal(fromCleared.error, null)
  assert.deepEqual(fromCleared.progress.passives, [])
  assert.equal(fromCleared.adventure.player.passive, null)
  assert.deepEqual({ x: fromCleared.adventure.player.x, y: fromCleared.adventure.player.y }, ENTRANCE)
  assert.equal(fromCleared.adventure.player.attackCooldownMax, .2)
  assert.equal(fromCleared.adventure.towerOutcome, 'broken')
  const roomSpots = ROOMS[v1Cleared.adventure.route[2]].sproutSpots
  assert.deepEqual(fromCleared.adventure.sprouts, [
    { x: roomSpots[0].x, y: roomSpots[0].y, element: 'fire', taken: true },
    { x: roomSpots[1].x, y: roomSpots[1].y, element: 'water', taken: false },
    { x: roomSpots[2].x, y: roomSpots[2].y, element: 'wood', taken: false },
  ])
  assert.equal(fromCleared.adventure.projectiles[0].bounceEnemies, false)
  assert.equal(Object.hasOwn(fromCleared.adventure.projectiles[0], 'toxic'), false)

  v1Cleared.adventure.player.decoy = true
  data.set(SAVE_KEY, JSON.stringify(v1Cleared))
  assert.equal(readSave(store).adventure.towerOutcome, 'survived')

  data.set(SAVE_KEY, '{"version":99}')
  assert.ok(readSave(store).error)
  assert.equal(data.get(SAVE_KEY), '{"version":99}')
})

test('60 Hz and 120 Hz produce identical movement, mana, cooldown and collision results', () => {
  for (const startInCombat of [false, true]) {
    const simulate = hz => {
      const [run, progress] = startInCombat ? freshCombat() : fresh()
      const clock = fixedClock(() => tick(run, progress, { dx: 1, slots: startInCombat ? [0] : [] }))
      for (let frame = 0; frame <= 3 * hz; frame++) clock.frame(1000 * frame / hz)
      return { run, progress }
    }
    assert.deepEqual(simulate(60), simulate(120))
  }
  let steps = 0
  const clock = fixedClock(() => steps++)
  clock.frame(0)
  clock.frame(10000)
  assert.equal(steps, 5)
  clock.reset()
  clock.frame(18000)
  assert.equal(steps, 5)
})

for (const sacrificeEgg of [false, true]) {
  test(`complete a seeded run with Magic Bolt, tower ${sacrificeEgg ? 'lost' : 'defended'}`, () => {
    const random = seededRandom(39)
    const run = newAdventure(random)
    const progress = createProgress()
    let tower
    let firstRoom
    for (let i = 0; i < 22000 && !run.result; i++) {
      if (run.player.points) allocatePoint(run.player, run.player.level % 3 === 0 ? 'spirit' : 'strength')
      const action = pilot(run, progress, sacrificeEgg)
      if (action.potion) assert.ok(buyPotion(progress, run.player, 'hp', 0))
      stepAdventure(run, progress, action, random)
      if (run.phase === 'cleared' && run.roomIndex === 0) firstRoom ??= run.player.hp
      if (run.phase === 'cleared' && run.egg) tower ??= { hits: run.egg.hits, reward: run.player.decoy }
    }
    assert.ok(firstRoom >= 90)
    assert.equal(tower.reward, !sacrificeEgg)
    assert.equal(tower.hits === 100, sacrificeEgg)
    assert.equal(run.towerOutcome, sacrificeEgg ? 'broken' : 'survived')
    assert.equal(run.result, 'victory')
    assert.equal(run.ending, sacrificeEgg ? 'broken' : 'guardian')
    assert.deepEqual(run.player.spells, { bolt: 1 })
  })
}

test('cast, enemy impact, wall impact and player damage report their actual simulation step', () => {
  const run = newAdventure(seededRandom(39))
  enterBattle(run)
  const progress = createProgress()
  const enemy = run.enemies[0]
  run.enemies = [enemy]
  Object.assign(enemy, { x: 82, y: 136, speed: 0, hp: 45 })
  const events = tick(run, progress, { slots: [0] })
  assert.equal(events[0].kind, 'cast')
  assert.equal(events[0].spell, 'bolt')
  assert.equal(events[0].angle, 0)
  assert.ok(!events.some(e => e.kind === 'hit'))
  while (run.projectiles.length) events.push(...tick(run, progress))
  assert.equal(events.filter(e => e.kind === 'hit').length, 1)
  assert.equal(enemy.hp, 25)

  Object.assign(run.player, { fx: -1, attackCooldown: 0 })
  const wall = tick(run, progress, { slots: [0] })
  while (run.projectiles.length) wall.push(...tick(run, progress))
  assert.ok(wall.some(e => e.kind === 'wall' && e.nx === 1))
  assert.ok(!wall.some(e => e.kind === 'hit'))
  enemy.x = 58
  assert.ok(tick(run, progress).some(e => e.kind === 'hurt'))
  assert.ok(!tick(run, progress).some(e => e.kind === 'hurt'))
})
