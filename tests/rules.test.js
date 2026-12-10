import assert from 'node:assert/strict'
import test from 'node:test'
import { aim, cast, updateProjectiles } from '../src/combat.js'
import { ENEMY_TYPES, updateEnemies } from '../src/enemies.js'
import { fixedClock, INTERMISSION, newAdventure, stepAdventure, STEP } from '../src/gameState.js'
import { activeRoom, EGG, EXIT, GATHER_GATE, NORMAL_ROOMS, RETURN_GATE, ROOMS, wallImpact } from '../src/map.js'
import { allocatePoint, buyPotion, createPlayer, damagePlayer, grantDecoy, heal, maxHp, maxMana, previewPotion } from '../src/player.js'
import { addMaterial, buyPassive, craft, sellMaterial } from '../src/skills.js'
import { createProgress, LEGACY_KEY, readSave, SAVE_KEY, writeSave } from '../src/storage.js'
import { pilot, seededRandom } from './pilot.js'

const random = () => .02
const tick = (run, progress, input = {}) => stepAdventure(run, progress, input, random)
const fresh = () => [newAdventure(random), createProgress()]
const killWave = (run, progress) => {
  for (const enemy of run.enemies) enemy.hp = 0
  return tick(run, progress)
}
const moveTo = (run, point) => Object.assign(run.player, point)

function advanceWave(run, progress) {
  for (let i = 0; i < INTERMISSION / STEP; i++) tick(run, progress)
}

test('five unique rooms, ten waves, spaced spawns and one atomic clear reward', () => {
  for (const seed of [39, 19, 31]) {
    const run = newAdventure(seededRandom(seed))
    assert.deepEqual(run.route.filter(id => id !== 'tower').sort(), [...NORMAL_ROOMS].sort())
    assert.ok([1, 2, 3].includes(run.route.indexOf('tower')))
    const progress = createProgress()
    for (let n = 1; n <= 10; n++) {
      assert.equal(run.wave, n)
      assert.equal(run.enemies.length, 4 + n)
      for (const enemy of run.enemies) {
        assert.equal(enemy.hp, ENEMY_TYPES[enemy.type].hp * (1 + .12 * (n - 1)))
        assert.equal(enemy.damage, ENEMY_TYPES[enemy.type].damage * (1 + .12 * (n - 1)))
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
  }
})

test('the egg survives hit 99 across waves, breaks at 100, and changes enemy targets', () => {
  const [run, progress] = fresh()
  killWave(run, progress)
  advanceWave(run, progress)
  killWave(run, progress)
  moveTo(run, EXIT)
  tick(run, progress)
  assert.equal(activeRoom(run).id, 'tower')
  const attacker = run.enemies.find(enemy => enemy.attacksEgg)
  run.enemies = [attacker]
  run.egg.hits = 98
  Object.assign(attacker, { x: EGG.x + 15, y: EGG.y })
  tick(run, progress)
  assert.equal(run.egg.hits, 99)
  killWave(run, progress)
  advanceWave(run, progress)
  assert.equal(run.egg.hits, 99)
  const next = run.enemies.find(enemy => enemy.attacksEgg)
  run.enemies = [next]
  Object.assign(next, { x: EGG.x + 15, y: EGG.y })
  tick(run, progress)
  assert.equal(run.egg.hits, 100)
  Object.assign(next, { x: run.player.x + 12, y: run.player.y, attack: 0 })
  const hp = run.player.hp
  tick(run, progress)
  assert.ok(run.player.hp < hp)
  killWave(run, progress)
  assert.equal(run.phase, 'cleared')
  assert.equal(run.player.decoy, false)
  assert.equal(run.completed, 4)
})

test('shield absorbs overflow, recovers independently, and permits one revival after depletion', () => {
  const [run, progress] = fresh()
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
  damagePlayer(p, 999)
  killWave(run, progress)
  assert.equal(run.result, 'defeat')
  assert.equal(progress.best, 0)
})

test('same-step death takes precedence over last enemy and wave reward', () => {
  const [run, progress] = fresh()
  run.route = ['library', 'tower', 'observatory', 'elements', 'altar']
  run.roomIndex = 4
  run.wave = 10
  run.completed = progress.best = 9
  const enemy = { ...run.enemies[0], id: 1000, x: 130, y: 136, hp: 1, attacksEgg: false }
  run.enemies = [enemy]
  Object.assign(run.player, { x: 119, y: 136, hp: 1 })
  tick(run, progress, { slots: [0] })
  assert.equal(run.enemies.length, 0)
  assert.equal(run.result, 'defeat')
  assert.equal(run.completed, 9)
  assert.equal(progress.gold, 10)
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

test('walls stop swept projectiles, bounce twice, and reverse orbit; contacts respect the orbit timer', () => {
  const [run] = fresh()
  const room = ROOMS.grove
  run.enemies = []
  Object.assign(run.player, { x: 30, y: 136, fx: -1, fy: 0 })
  cast(run, room, 0, [])
  for (let i = 0; i < 4; i++) updateProjectiles(run, room, STEP, [])
  assert.equal(run.projectiles.length, 0)

  run.player.attackCooldown = 0
  run.player.passives = ['bounce', null, null]
  cast(run, room, 0, [])
  const straight = run.projectiles[0]
  straight.vx = -40_000
  updateProjectiles(run, room, STEP, [])
  assert.equal(straight.bounces, 0)
  assert.ok(straight.vx < 0)
  updateProjectiles(run, room, STEP, [])
  assert.equal(run.projectiles.length, 0)

  run.player.attackCooldown = 0
  run.player.passives = ['bounce', 'orbit', null]
  cast(run, room, 0, [])
  const orbit = run.projectiles[0]
  for (let i = 0; i < 7 && orbit.turn === 1; i++) updateProjectiles(run, room, STEP, [])
  assert.equal(orbit.turn, -1)
  assert.equal(orbit.bounces, 1)

  run.player.attackCooldown = 0
  run.player.passives = ['orbit', null, null]
  run.player.x = 84
  run.projectiles = []
  const enemy = { x: 84, y: 136, radius: 80, hp: 200, id: 12 }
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
  const [run] = fresh()
  const target = { x: 180, y: 136, hp: 50, id: 1, radius: 6 }
  const other = { x: 148, y: 152, hp: 50, id: 2, radius: 6 }
  run.enemies = [target, other]
  run.player.passives = ['homing', null, null]
  cast(run, ROOMS.grove, 0, [])
  const shot = run.projectiles[0]
  assert.equal(shot.target, 1)
  target.y -= 20
  updateProjectiles(run, ROOMS.grove, STEP, [])
  assert.ok(shot.vy < 0)
  const vector = [shot.vx, shot.vy]
  target.hp = 0
  updateProjectiles(run, ROOMS.grove, STEP, [])
  assert.deepEqual([shot.target, shot.vx, shot.vy], [null, ...vector])
})

test('enemy routes around a blocked aisle without crossing walls', () => {
  const [run] = fresh()
  moveTo(run, { x: 187, y: 56 })
  const enemy = { ...run.enemies[0], x: 78, y: 55, radius: 6 }
  run.enemies = [enemy]
  assert.ok(wallImpact(ROOMS.library, enemy.x, enemy.y, run.player.x - enemy.x, run.player.y - enemy.y))
  for (let i = 0; i < 270; i++) updateEnemies(run, ROOMS.library, STEP)
  assert.ok(enemy.x > 155)
})

test('gathering is optional, returns to the same cleared room and allows one pickup per point', () => {
  const [run, progress] = fresh()
  killWave(run, progress)
  advanceWave(run, progress)
  killWave(run, progress)
  const before = { ...progress.materials }
  moveTo(run, GATHER_GATE)
  tick(run, progress)
  assert.equal(run.safe, true)
  for (const point of run.grove.points) {
    moveTo(run, { x: point.x, y: point.y })
    tick(run, progress)
    tick(run, progress)
    assert.equal(point.taken, true)
  }
  assert.equal(Object.keys(before).reduce((diff, key) => diff + progress.materials[key] - before[key], 0), 3)
  moveTo(run, RETURN_GATE)
  tick(run, progress)
  assert.deepEqual([run.safe, run.phase, run.completed, run.roomIndex], [false, 'cleared', 2, 0])
  moveTo(run, GATHER_GATE)
  tick(run, progress)
  assert.equal(run.safe, false)
})

test('recipe deduction, repeated healing, limited materials, spending, and progress persist across runs', () => {
  const progress = createProgress()
  const p = createPlayer()
  progress.materials.water = 2
  assert.equal(craft(progress, p, 'heal'), false)
  assert.equal(progress.materials.water, 2)
  progress.materials.wood = 2
  assert.equal(craft(progress, p, 'heal'), true)
  assert.equal(craft(progress, p, 'heal'), true)
  assert.equal(p.spells.heal, 2)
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
  assert.deepEqual(next.player.passives, [null, null, null])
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

test('versioned snapshot round-trips active projectiles and a legacy save imports coins only', () => {
  const data = new Map()
  const store = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const legacy = JSON.stringify({ player: { gold: 820, hp: 22 }, best: 8 })
  data.set(LEGACY_KEY, legacy)
  const migrated = readSave(store)
  assert.equal(migrated.progress.gold, 820)
  assert.equal(migrated.progress.best, 0)
  assert.equal(migrated.adventure, null)
  const run = newAdventure(random)
  cast(run, activeRoom(run), 0, [])
  assert.ok(writeSave(store, migrated.progress, run))
  assert.deepEqual(readSave(store).adventure, run)
  assert.equal(data.get(LEGACY_KEY), legacy)
  data.set(SAVE_KEY, '{"version":99}')
  assert.ok(readSave(store).error)
  assert.equal(data.get(SAVE_KEY), '{"version":99}')
})

test('60 Hz and 120 Hz produce identical movement, mana, cooldown and collision results', () => {
  function simulate(hz) {
    const [run, progress] = fresh()
    const clock = fixedClock(() => tick(run, progress, { dx: 1, slots: [0] }))
    for (let frame = 0; frame <= 3 * hz; frame++) clock.frame(1000 * frame / hz)
    return { run, progress }
  }
  assert.deepEqual(simulate(60), simulate(120))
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
    for (let i = 0; i < 20000 && !run.result; i++) {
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
    assert.equal(run.result, 'victory')
    assert.deepEqual(run.player.spells, { bolt: 1 })
  })
}

test('cast, enemy impact, wall impact and player damage report their actual simulation step', () => {
  const run = newAdventure(seededRandom(39))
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
