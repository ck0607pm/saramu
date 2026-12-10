import { activeRoom, COLS, EGG, EXIT, GATHER_GATE, HEIGHT, RETURN_GATE, ROWS, TILE, WIDTH } from './map.js'
import { ELEMENTS, SPELLS } from './skills.js'
import { drawLandmarks } from './roomArt.js'

const enemies = ['mite', 'wisp', 'shade', 'sentinel']
const spells = Object.keys(SPELLS)
const accent = ['#e7ac74', '#9acbeb', '#91d9ba', '#d197ba', '#ffce8c', '#9eedaa']
const artUrl = new URL('../assets/dungeon.png', import.meta.url)

function tile(ctx, atlas, col, row, x, y, size = TILE) {
  ctx.drawImage(atlas, col * TILE, row * TILE, TILE, TILE, Math.round(x), Math.round(y), size, size)
}

function ring(ctx, x, y, radius, color, points = 24, offset = 0) {
  ctx.fillStyle = color
  for (let i = 0; i < points; i++) {
    const angle = i / points * Math.PI * 2 + offset
    ctx.fillRect(Math.round(x + Math.cos(angle) * radius), Math.round(y + Math.sin(angle) * radius * .72), 1, 1)
  }
}

function lamp(ctx, x, y, color, size) {
  for (let i = size; i > 0; i -= 8) {
    ctx.globalAlpha = .028
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, i, i * .82, 0, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawRoom(ctx, atlas, room) {
  const { palette, grid } = room
  ctx.fillStyle = '#161420'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const wall = grid[row * COLS + col]
      const hash = (col * 11 + row * 13 + col * row * 7 + palette * 5) % 27
      const tex = wall === 2 ? 5 : wall ? (row === 1 ? 7 : 4) : hash === 3 ? 6 : hash % 4
      tile(ctx, atlas, tex, palette, col * TILE, row * TILE)
      if (!wall) {
        ctx.fillStyle = (col + row) % 3 ? '#211e2a91' : '#24212c86'
        ctx.fillRect(col * TILE, row * TILE, TILE, TILE)
      }
    }
  }
  ctx.fillStyle = '#3d3045'
  ctx.fillRect(0, 258, WIDTH, 1)
  for (let x = 32; x < WIDTH - 24; x += 16) {
    ctx.fillStyle = x % 64 ? '#2c2335' : accent[palette]
    ctx.fillRect(x, 261, x % 64 ? 3 : 7, 2)
  }
  for (const x of [46, 142, 336, 434]) {
    lamp(ctx, x, 30, accent[palette], 49)
    ctx.fillStyle = '#171425'
    ctx.fillRect(x - 3, 22, 7, 7)
    ctx.fillStyle = accent[palette]
    ctx.fillRect(x - 2, 21, 5, 4)
    ctx.fillRect(x, 19, 2, 2)
    ctx.fillStyle = '#fff1cf'
    ctx.fillRect(x, 22, 2, 3)
  }
  drawLandmarks(ctx, room)
  if (room.id === 'library') {
    ctx.fillStyle = '#3a2935'
    ctx.fillRect(22, 120, 436, 32)
    for (const y of [122, 149]) {
      ctx.fillStyle = '#654752'
      ctx.fillRect(22, y, 436, 1)
      for (let x = 26; x < 454; x += 9) ctx.fillRect(x, y === 122 ? 124 : 147, 3, 1)
    }
  }
  const details = {
    library: [[240, 136, 39]], observatory: [[96, 136, 26], [280, 136, 41]],
    elements: [[184, 138, 35], [390, 142, 24]], altar: [[240, 136, 51]],
    tower: [[240, 136, 42]], grove: [[240, 136, 58]],
  }
  for (const [x, y, radius] of details[room.id]) {
    ring(ctx, x, y, radius, '#776171', 32)
    ring(ctx, x, y, radius - 4, '#685067', 44)
  }
  for (const [x, y] of [[24, 48], [456, 48], [24, 224], [456, 224]]) {
    ctx.fillStyle = accent[palette]
    ctx.fillRect(x - 2, y, 5, 1)
    ctx.fillRect(x, y - 2, 1, 5)
  }
}

function portal(ctx, atlas, point, type, time) {
  const color = ['#bb8bff', '#94e8ad', '#a7e1e3'][type - 2]
  lamp(ctx, point.x, point.y, color, 28)
  ring(ctx, point.x, point.y, 19, color, 18, time * 1.4)
  ring(ctx, point.x, point.y, 14, color, 12, -time)
  tile(ctx, atlas, type, 13, point.x - 16, point.y - 16, 32)
  const x = point.x, y = point.y
  ctx.fillStyle = color
  if (type === 3) {
    // Paired leaves grow above the gathering gate.
    ctx.fillRect(x - 1, y - 10, 2, 9)
    ctx.fillRect(x - 6, y - 13, 4, 4)
    ctx.fillRect(x - 4, y - 10, 4, 3)
    ctx.fillRect(x + 1, y - 13, 4, 4)
    ctx.fillRect(x + 4, y - 15, 3, 3)
  } else {
    const sign = type === 2 ? 1 : -1
    for (let i = -4; i <= 4; i++) ctx.fillRect(x + sign * (4 - Math.abs(i)), y - 10 + i, 3, 2)
    ctx.fillRect(x - 4, y - 10, 8, 2)
  }
}

function effect(ctx, fx, elapsed, reduced) {
  const x = Math.round(fx.x), y = Math.round(fx.y)
  const t = reduced ? .45 : elapsed / fx.duration
  const reach = 3 + Math.round(7 * t)
  ctx.fillStyle = fx.color
  if (fx.kind === 'destination') {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      ctx.fillRect(x + dx * 5 - 1, y + dy * 3, 3, 1)
      ctx.fillRect(x + dx * 6, y + dy * 2, 1, 2)
    }
    ctx.fillRect(x, y, 1, 1)
  } else if (fx.kind === 'cast' && fx.spell !== 'heal') {
    const cx = x + Math.round(Math.cos(fx.angle) * 10), cy = y + Math.round(Math.sin(fx.angle) * 10)
    ctx.fillRect(cx - 3, cy, 7, 1)
    ctx.fillRect(cx, cy - 3, 1, 7)
  } else if (fx.kind === 'wall') {
    for (const offset of [-3, 0, 3]) {
      const dx = fx.nx * reach + fx.ny * offset
      const dy = fx.ny * reach + fx.nx * offset
      ctx.fillRect(x + dx, y + dy, 2, 2)
    }
  } else if (fx.kind === 'hit' || fx.kind === 'splash') {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      ctx.fillRect(x + dx * reach, y + dy * reach, 2, 2)
      ctx.fillRect(x + dx * (reach - 1), y + dy * (reach - 1), 2, 2)
    }
    if (fx.kind === 'splash') ring(ctx, x, y, reduced ? 17 : 8 + t * 32, fx.color, 20)
  } else if (fx.kind === 'hurt') {
    ctx.fillRect(x - 11, y - 7, 2, 12)
    ctx.fillRect(x + 10, y - 7, 2, 12)
  } else {
    ring(ctx, x, y, 5 + t * 10, fx.color, fx.kind === 'kill' ? 8 : 16)
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.imageSmoothingEnabled = false
  const atlas = new Image()
  atlas.addEventListener('error', () => canvas.dispatchEvent(new Event('art-error')), { once: true })
  atlas.src = artUrl.href
  const backgrounds = new Map()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let effects = []
  let previousTime = 0
  let previousRoom = null

  function draw(run) {
    if (!atlas.complete || !atlas.naturalWidth) {
      ctx.fillStyle = '#211c2a'
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
      return
    }
    const room = activeRoom(run)
    if (!backgrounds.has(room.id)) {
      const layer = document.createElement('canvas')
      layer.width = WIDTH
      layer.height = HEIGHT
      drawRoom(layer.getContext('2d'), atlas, room)
      const texture = document.createElement('canvas')
      texture.width = texture.height = TILE * 2
      const pattern = texture.getContext('2d')
      for (let i = 0; i < 4; i++) tile(pattern, atlas, i, room.palette, i % 2 * TILE, Math.floor(i / 2) * TILE)
      backgrounds.set(room.id, { layer, texture: texture.toDataURL() })
    }
    const background = backgrounds.get(room.id)
    if (previousRoom !== room) {
      canvas.closest('.play').style.setProperty('--room-texture', `url("${background.texture}")`)
    }
    if (previousRoom !== room || run.time < previousTime) effects = []
    previousRoom = room
    previousTime = run.time
    ctx.drawImage(background.layer, 0, 0)
    const p = run.player
    const time = run.time
    const animation = motion.matches ? 0 : time
    lamp(ctx, p.x, p.y, '#6cf0cd', 37)
    if (run.safe) {
      portal(ctx, atlas, RETURN_GATE, 4, animation)
      for (const point of run.grove.points) {
        if (point.taken) continue
        const color = ELEMENTS[point.element].color
        lamp(ctx, point.x, point.y, color, 30)
        const y = point.y + (motion.matches ? 0 : Math.round(Math.sin(time * 5 + point.x) * 2))
        tile(ctx, atlas, 5, 13, point.x - 8, y - 10)
        ring(ctx, point.x, point.y, 11, color, 9, animation)
      }
    } else {
      if (run.phase === 'cleared') {
        portal(ctx, atlas, EXIT, 2, animation)
        if (!run.grove.visited) portal(ctx, atlas, GATHER_GATE, 3, animation)
      }

      if (run.egg) {
        const intact = run.egg.hits < 100
        if (intact) lamp(ctx, EGG.x, EGG.y, '#ffb866', 62)
        ctx.fillStyle = '#261c2b'
        ctx.fillRect(EGG.x - 14, EGG.y + 5, 28, 7)
        ctx.fillStyle = '#b07a5d'
        ctx.fillRect(EGG.x - 13, EGG.y + 5, 26, 2)
        tile(ctx, atlas, intact ? 0 : 1, 13, EGG.x - 12, EGG.y - 15, 24)
        if (intact) {
          ctx.fillStyle = '#211a28'
          ctx.fillRect(EGG.x - 12, EGG.y + 13, 24, 3)
          ctx.fillStyle = run.egg.flash > 0 ? '#fff4ca' : '#edaf75'
          ctx.fillRect(EGG.x - 12, EGG.y + 13, Math.ceil(24 * (100 - run.egg.hits) / 100), 2)
        }
      }
    }

    const actors = [...run.enemies, p].sort((a, b) => a.y - b.y)
    for (const actor of actors) {
      const x = Math.round(actor.x)
      const y = Math.round(actor.y)
      if (actor === p) {
        const direction = (Math.round(Math.atan2(p.fy, p.fx) / (Math.PI / 4)) + 8) % 8
        const phase = p.hurt > 0 ? 3 : p.casting > 0 ? 2 : p.moving && Math.floor(animation * 13) % 2 ? 1 : Math.floor(animation * 3) % 4 === 2 ? 1 : 0
        if (p.shield) ring(ctx, x, y, 12, '#c49cfb', 23, animation)
        tile(ctx, atlas, direction, 6 + phase, x - 10, y - 12, 20)
        // Three stepped pixels form a facing chevron outside the slime's silhouette.
        const tipX = x + p.fx * 14, tipY = y + p.fy * 12 - 2
        for (const side of [-1, 0, 1]) {
          const cx = Math.round(tipX - Math.abs(side) * p.fx * 2 - side * p.fy * 2)
          const cy = Math.round(tipY - Math.abs(side) * p.fy * 2 + side * p.fx * 2)
          ctx.fillStyle = '#162a32'
          ctx.fillRect(cx - 1, cy - 1, 4, 4)
          ctx.fillStyle = '#cbffe3'
          ctx.fillRect(cx, cy, 2, 2)
        }
      } else {
        const phase = Math.floor(animation * 6 + actor.id) % 2
        tile(ctx, atlas, enemies.indexOf(actor.type), 10 + phase, x - 8, y - 9)
        if (actor.hurt > 0) {
          ctx.fillStyle = '#ffead0'
          ctx.fillRect(x - 9, y - 4, 1, 5)
          ctx.fillRect(x + 8, y - 4, 1, 5)
        }
        if (actor.hurt > 0 || actor.hp < actor.maxHp) {
          ctx.fillStyle = '#1e1723'
          ctx.fillRect(x - 6, y - 10, 12, 2)
          ctx.fillStyle = actor.poison ? '#b9dd79' : actor.slow ? '#83cee4' : '#ffa086'
          ctx.fillRect(x - 6, y - 10, Math.ceil(actor.hp / actor.maxHp * 12), 1)
        }
      }
    }
    for (const shot of run.projectiles) {
      const color = SPELLS[shot.id].color
      const speed = Math.hypot(shot.vx, shot.vy)
      if (!shot.orbit && !motion.matches) {
        ctx.fillStyle = color
        ctx.globalAlpha = .62
        for (const offset of [4, 7, 10]) ctx.fillRect(Math.round(shot.x - shot.vx / speed * offset), Math.round(shot.y - shot.vy / speed * offset), 2, 2)
        ctx.globalAlpha = 1
      }
      tile(ctx, atlas, spells.indexOf(shot.id), 12, shot.x - 6, shot.y - 6, 12)
    }
    effects = effects.filter(fx => time - fx.start < fx.duration)
    for (const fx of effects) effect(ctx, fx, time - fx.start, motion.matches)
    if (p.hurt > 0) {
      ctx.fillStyle = '#e48989'
      ctx.fillRect(0, 0, WIDTH, 2)
      ctx.fillRect(0, HEIGHT - 2, WIDTH, 2)
    }
  }
  return {
    draw,
    addEffects(events, time) {
      for (const event of events) {
        if (!event.color) continue
        const duration = event.kind === 'destination' ? .55 : event.kind === 'cast' ? .14 : .24
        effects.push({ ...event, start: time, duration })
      }
      if (effects.length > 60) effects.splice(0, effects.length - 60)
    },
    reset() { effects = []; previousRoom = null },
  }
}
