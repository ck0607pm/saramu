export const WIDTH = 480
export const HEIGHT = 270
export const TILE = 16
export const COLS = 30
export const ROWS = 16
export const ENTRANCE = { x: 48, y: 136 }
export const EXIT = { x: 438, y: 136 }
export const GATHER_GATE = { x: 86, y: 216 }
export const RETURN_GATE = { x: 44, y: 136 }
export const EGG = { x: 240, y: 136 }

const roomData = {
  library: ['藏書室', 0, [[6, 3, 4, 1], [6, 12, 4, 1], [13, 5, 1, 2], [13, 10, 1, 2], [19, 4, 4, 1], [19, 11, 4, 1]], ['wisp', 'mite', 'wisp', 'sentinel']],
  observatory: ['星儀室', 1, [[7, 5, 1, 2], [7, 10, 1, 2], [13, 3, 1, 1], [13, 12, 1, 1], [16, 7, 2, 2], [22, 5, 1, 2], [22, 10, 1, 2]], ['wisp', 'shade', 'mite', 'wisp']],
  elements: ['元素廳', 2, [[5, 4, 2, 2], [9, 10, 2, 1], [13, 6, 2, 2], [18, 9, 2, 2], [22, 4, 2, 2], [24, 11, 2, 2]], ['mite', 'sentinel', 'shade', 'mite']],
  altar: ['核心祭壇室', 3, [[6, 6, 2, 1], [8, 10, 2, 1], [12, 4, 2, 1], [14, 11, 2, 1], [18, 4, 2, 1], [21, 11, 2, 1], [23, 6, 2, 1]], ['sentinel', 'shade', 'wisp', 'sentinel']],
  tower: ['守塔房', 4, [[7, 4, 1, 2], [7, 11, 1, 2], [21, 4, 1, 2], [21, 11, 1, 2]], ['mite', 'wisp', 'shade', 'mite', 'sentinel']],
  grove: ['元素採集區', 5, [[9, 3, 2, 1], [12, 12, 2, 1], [17, 3, 2, 2], [22, 11, 2, 2], [24, 5, 1, 2]], []],
}

const spawnCells = [
  [26, 4], [26, 11], [18, 2], [18, 13], [27, 8], [11, 2], [11, 13],
  [23, 2], [23, 13], [4, 3], [4, 12], [16, 2], [16, 13], [27, 6], [27, 10],
  [11, 5], [11, 10], [23, 8], [20, 8], [4, 6],
]

export const ROOMS = Object.fromEntries(Object.entries(roomData).map(([id, [name, palette, blocks, types]]) => {
  const grid = new Uint8Array(COLS * ROWS)
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (row < 2 || row === ROWS - 1 || col === 0 || col === COLS - 1) grid[row * COLS + col] = 1
    }
  }
  for (const [x, y, width, height] of blocks) {
    for (let row = y; row < y + height; row++) grid.fill(2, row * COLS + x, row * COLS + x + width)
  }
  const offset = [0, 4, 7, 11, 2, 0][palette]
  const spawns = [...spawnCells.slice(offset), ...spawnCells.slice(0, offset)]
    .filter(([x, y]) => grid[y * COLS + x] === 0)
    .map(([x, y]) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 }))
  return [id, { id, name, palette, blocks, types, grid, spawns }]
}))

export const NORMAL_ROOMS = ['library', 'observatory', 'elements', 'altar']
export const DIST = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function solid(room, col, row) {
  return col < 0 || col >= COLS || row < 0 || row >= ROWS || room.grid[row * COLS + col] !== 0
}

export function isFree(room, x, y, radius = 0) {
  for (let row = Math.floor((y - radius) / TILE); row <= Math.floor((y + radius) / TILE); row++) {
    for (let col = Math.floor((x - radius) / TILE); col <= Math.floor((x + radius) / TILE); col++) {
      if (solid(room, col, row)) return false
    }
  }
  return true
}

export function slide(room, entity, dx, dy, radius) {
  if (isFree(room, entity.x + dx, entity.y, radius)) entity.x += dx
  if (isFree(room, entity.x, entity.y + dy, radius)) entity.y += dy
}

function slab(origin, delta, lo, hi) {
  if (!delta) return origin >= lo && origin <= hi ? [-Infinity, Infinity] : [Infinity, -Infinity]
  return delta > 0 ? [(lo - origin) / delta, (hi - origin) / delta] : [(hi - origin) / delta, (lo - origin) / delta]
}

export function wallImpact(room, x, y, dx, dy, radius = 0) {
  let hit = null
  const left = Math.floor((Math.min(x, x + dx) - radius) / TILE)
  const right = Math.floor((Math.max(x, x + dx) + radius) / TILE)
  const top = Math.floor((Math.min(y, y + dy) - radius) / TILE)
  const bottom = Math.floor((Math.max(y, y + dy) + radius) / TILE)
  for (let row = top; row <= bottom; row++) {
    for (let col = left; col <= right; col++) {
      if (!solid(room, col, row)) continue
      const [nearX, farX] = slab(x, dx, col * TILE - radius, (col + 1) * TILE + radius)
      const [nearY, farY] = slab(y, dy, row * TILE - radius, (row + 1) * TILE + radius)
      const near = Math.max(nearX, nearY)
      if (near < 0 || near > Math.min(1, farX, farY)) continue
      if (!hit || near < hit.t) hit = { t: near, nx: nearX >= nearY ? -Math.sign(dx) : 0, ny: nearY >= nearX ? -Math.sign(dy) : 0 }
      else if (near === hit.t) {
        if (nearX >= nearY) hit.nx = -Math.sign(dx)
        if (nearY >= nearX) hit.ny = -Math.sign(dy)
      }
    }
  }
  return hit
}

export function circleImpact(x, y, dx, dy, target, radius) {
  const ox = x - target.x
  const oy = y - target.y
  const c = ox * ox + oy * oy - radius * radius
  if (c <= 0) return 0
  const length2 = dx * dx + dy * dy
  const dot = ox * dx + oy * dy
  const disc = dot * dot - length2 * c
  if (!length2 || dot >= 0 || disc < 0) return Infinity
  const time = (-dot - Math.sqrt(disc)) / length2
  return time <= 1 ? time : Infinity
}

export const tileIndex = point => Math.floor(point.y / TILE) * COLS + Math.floor(point.x / TILE)
const tileCenter = index => ({ x: (index % COLS + .5) * TILE, y: (Math.floor(index / COLS) + .5) * TILE })
const flowCache = new WeakMap()

function flow(room, target) {
  const index = tileIndex(target)
  const cache = flowCache.get(room) ?? new Map()
  flowCache.set(room, cache)
  if (cache.has(index)) return cache.get(index)
  const next = new Int16Array(room.grid.length).fill(-1)
  const queue = [index]
  next[index] = index
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]
    for (const neighbor of [cell - COLS, cell + COLS, cell - 1, cell + 1]) {
      if (room.grid[neighbor] !== 0 || next[neighbor] !== -1) continue
      next[neighbor] = cell
      queue.push(neighbor)
    }
  }
  cache.set(index, next)
  return next
}

export function waypoint(room, actor, target, radius) {
  if (!wallImpact(room, actor.x, actor.y, target.x - actor.x, target.y - actor.y, radius)) return target
  const current = tileIndex(actor)
  const next = flow(room, target)[current]
  if (next === -1 || next === current) return actor
  const point = tileCenter(next)
  return wallImpact(room, actor.x, actor.y, point.x - actor.x, point.y - actor.y, radius) ? tileCenter(current) : point
}

export const activeRoom = run => ROOMS[run.safe ? 'grove' : run.route[run.roomIndex]]
