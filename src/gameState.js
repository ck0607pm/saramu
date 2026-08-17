// 遊戲狀態管理
export const GameState = {
  INIT: 'init',
  SELECT_COLOR: 'selectColor',
  SELECT_DEPTH: 'selectDepth',
  PLAYING: 'playing',
  GAME_OVER: 'gameOver'
};

export const DepthLevels = {
  SHALLOW: { id: 'shallow', name: '淺層', minLevel: 1, maxLevel: 15, enemyCountPerArea: 6, color: '#0b1220' },
  MIDDLE: { id: 'middle', name: '中層', minLevel: 20, maxLevel: 30, enemyCountPerArea: 8, color: '#111827' },
  DEEP: { id: 'deep', name: '深層', minLevel: 40, maxLevel: 50, enemyCountPerArea: 10, color: '#0f172a' }
};

// 生物資料庫 - 基於真實生物
export const BiomeCreatures = {
  shallow: [
    // 淺層：現實世界的小型生物
    { id: 'cricket', name: '蟋蟀', realName: '台灣蟋蟀', type: 'insect', radius: 8, speed: 60, hp: 15, damage: 5, color: '#a78bfa', skillPool: ['dash', 'glide'] },
    { id: 'ant', name: '螞蟻', realName: '黑色家蟻', type: 'insect', radius: 6, speed: 70, hp: 10, damage: 4, color: '#94a3b8', skillPool: ['slash', 'dash'] },
    { id: 'lizard', name: '蜥蜴', realName: '台灣草蜥', type: 'reptile', radius: 12, speed: 50, hp: 25, damage: 7, color: '#fca5a5', skillPool: ['slash', 'glide', 'sting'] },
    { id: 'toad', name: '蟾蜍', realName: '黑眶蟾蜍', type: 'amphibian', radius: 14, speed: 35, hp: 35, damage: 6, color: '#fbbf24', skillPool: ['poison', 'heal', 'shell'] },
    { id: 'spider', name: '蜘蛛', realName: '狼蛛', type: 'arachnid', radius: 10, speed: 65, hp: 20, damage: 8, color: '#cbd5e1', skillPool: ['sting', 'dash', 'poison'] }
  ],
  middle: [
    // 中層：較大型的生物
    { id: 'centipede', name: '蜈蚣', realName: '台灣蜈蚣', type: 'arthropod', radius: 18, speed: 65, hp: 45, damage: 11, color: '#f97316', skillPool: ['slash', 'poison', 'dash'] },
    { id: 'bat', name: '蝙蝠', realName: '台灣家蝠', type: 'mammal', radius: 16, speed: 90, hp: 30, damage: 9, color: '#6366f1', skillPool: ['dash', 'glide', 'sting'] },
    { id: 'snake', name: '蛇', realName: '黑眉錦蛇', type: 'reptile', radius: 20, speed: 55, hp: 50, damage: 12, color: '#059669', skillPool: ['slash', 'poison', 'dash'] },
    { id: 'crab', name: '蟹', realName: '台灣溪蟹', type: 'crustacean', radius: 16, speed: 40, hp: 55, damage: 10, color: '#c084fc', skillPool: ['slash', 'shell', 'dash'] },
    { id: 'salamander', name: '蠑螈', realName: '台灣山椒魚', type: 'amphibian', radius: 14, speed: 45, hp: 40, damage: 9, color: '#ec4899', skillPool: ['poison', 'glide', 'sting'] }
  ],
  deep: [
    // 深層：強大的生物和神話級生物
    { id: 'giant_scorpion', name: '巨蠍', realName: '史前蠍王', type: 'mythic', radius: 28, speed: 60, hp: 100, damage: 18, color: '#fbbf24', skillPool: ['slash', 'poison', 'dash', 'shell'] },
    { id: 'dragon_lizard', name: '龍蜥', realName: '地下龍族', type: 'mythic', radius: 32, speed: 70, hp: 120, damage: 20, color: '#dc2626', skillPool: ['slash', 'poison', 'glide', 'heal'] },
    { id: 'ancient_worm', name: '古蟲', realName: '上古蚯蚓', type: 'mythic', radius: 24, speed: 50, hp: 110, damage: 16, color: '#8b5cf6', skillPool: ['poison', 'dash', 'shell', 'heal'] },
    { id: 'cave_leviathan', name: '洞穴巨獸', realName: '深淵獵食者', type: 'mythic', radius: 36, speed: 65, hp: 140, damage: 22, color: '#0ea5e9', skillPool: ['slash', 'poison', 'glide', 'shell'] }
  ]
};

export const ColorPalette = [
  { hex: '#5eead4', name: '青色（預設）', desc: '純淨的史萊姆顏色' },
  { hex: '#fca5a5', name: '紅色', desc: '火焰般的紅' },
  { hex: '#93c5fd', name: '藍色', desc: '天空般的藍' },
  { hex: '#fbbf24', name: '金色', desc: '耀眼的金黃' },
  { hex: '#86efac', name: '綠色', desc: '生命的綠' },
  { hex: '#a78bfa', name: '紫色', desc: '神秘的紫' },
  { hex: '#f87171', name: '深紅', desc: '血紅色' },
  { hex: '#7dd3fc', name: '淺藍', desc: '清爽的淺藍' },
  { hex: '#fb923c', name: '橙色', desc: '溫暖的橙' },
  { hex: '#c4b5fd', name: '淡紫', desc: '柔和的淡紫' }
];
