import { cast } from '../src/combat.js'
import { newAdventure, stepAdventure } from '../src/gameState.js'
import { activeRoom, EXIT, HUB_PORTAL } from '../src/map.js'
import { equipPassive } from '../src/skills.js'
import { createProgress, VERSION } from '../src/storage.js'
import { seededRandom } from './pilot.js'

export function fixture(wave, progress = createProgress()) {
  const random = seededRandom(39)
  const adventure = newAdventure(random)
  while (adventure.wave < wave) {
    if (adventure.phase === 'hub') Object.assign(adventure.player, HUB_PORTAL)
    if (adventure.phase === 'combat') for (const enemy of adventure.enemies) enemy.hp = 0
    if (adventure.phase === 'cleared') Object.assign(adventure.player, EXIT)
    stepAdventure(adventure, progress, {}, random)
  }
  return { version: VERSION, savedAt: 1, adventure, progress }
}

export function denseWaveTen() {
  const snapshot = fixture(10)
  snapshot.adventure.player.x = 210
  snapshot.adventure.player.y = 112
  snapshot.progress.passives = ['split']
  equipPassive(snapshot.progress, snapshot.adventure.player, 'split', 'bolt')
  for (let i = 0; i < 2; i++) {
    snapshot.adventure.player.attackCooldown = 0
    snapshot.adventure.player.fy = i ? 1 : 0
    cast(snapshot.adventure, activeRoom(snapshot.adventure), 0, [])
  }
  return snapshot
}
