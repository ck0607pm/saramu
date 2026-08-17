import * as GameState from './gameState.js';

export const enemies = [];

function rand(min,max){return min+Math.random()*(max-min)}

// 保留舊的模板供後向相容性
const TEMPLATES = {
  crawler:{radius:18,speed:52,hp:30,damage:8,color:'#fca5a5'},
  hunter:{radius:20,speed:66,hp:42,damage:10,color:'#93c5fd'},
  brute:{radius:24,speed:46,hp:62,damage:14,color:'#fbbf24'},
  boss:{radius:32,speed:55,hp:160,damage:18,color:'#fbbf24'}
};

export function createEnemy(type, playerAreaIndex = 0, playerX=480, playerY=270){
  const cfg = TEMPLATES[type] || TEMPLATES.crawler;
  const angle = Math.random()*Math.PI*2; const dist = 120 + Math.random()*220;
  return {
    x: playerX+Math.cos(angle)*dist,
    y: playerY+Math.sin(angle)*dist,
    radius: cfg.radius,
    speed: cfg.speed + playerAreaIndex*5,
    hp: cfg.hp + playerAreaIndex*10,
    maxHp: cfg.hp + playerAreaIndex*10,
    damage: cfg.damage + playerAreaIndex*2,
    color: cfg.color,
    type,
    attackCooldown: rand(0.6,1.5),
    dead:false,
    skillPool:['slash','dash','heal','poison','shell','sting','glide']
  };
}

export function createCreatureEnemy(creatureData, playerAreaIndex = 0, playerX=480, playerY=270){
  const angle = Math.random()*Math.PI*2; 
  const dist = 120 + Math.random()*220;
  const hpBase = creatureData.hp + playerAreaIndex * 8;
  return {
    x: playerX+Math.cos(angle)*dist,
    y: playerY+Math.sin(angle)*dist,
    radius: creatureData.radius,
    speed: creatureData.speed + playerAreaIndex*3,
    hp: hpBase,
    maxHp: hpBase,
    damage: creatureData.damage + playerAreaIndex*2,
    color: creatureData.color,
    type: creatureData.id,
    name: creatureData.name,
    attackCooldown: rand(0.6,1.5),
    dead:false,
    skillPool: creatureData.skillPool || ['slash','dash','heal','poison']
  };
}

export function spawnAreaEnemies(areaCfg, player, depthId = 'shallow'){
  enemies.length = 0;
  const total = areaCfg.enemyCount || 6;
  const creatures = GameState.BiomeCreatures[depthId] || GameState.BiomeCreatures.shallow;
  
  for (let i=0;i<total;i++){ 
    const creature = creatures[Math.floor(Math.random()*creatures.length)];
    enemies.push(createCreatureEnemy(creature, player.areaIndex, player.x, player.y)); 
  }
  
  // Boss戰
  if (areaCfg.boss){ 
    const bossCreatures = GameState.BiomeCreatures[depthId] || GameState.BiomeCreatures.shallow;
    const bossType = bossCreatures[bossCreatures.length - 1]; // 最強的生物作為Boss
    const boss = createCreatureEnemy(bossType, player.areaIndex + 2, player.x, player.y);
    boss.name = `${GameState.DepthLevels[depthId].name}首領 - ${boss.name}`;
    boss.hp *= 1.5;
    boss.maxHp *= 1.5;
    boss.damage *= 1.3;
    boss.skillPool = ['boss_core','slash','poison','glide'];
    enemies.push(boss); 
  }
}

export function updateEnemies(dt, player, createParticles, setMessage){
  for (const enemy of enemies){ if (enemy.dead) continue; const dx=player.x-enemy.x, dy=player.y-enemy.y; const dist=Math.hypot(dx,dy)||1; if (dist<200){ enemy.x += (dx/dist)*enemy.speed*dt; enemy.y += (dy/dist)*enemy.speed*dt; } else { enemy.x += Math.cos((enemy.x+performance.now()*0.001)*0.08)*8*dt; enemy.y += Math.sin((enemy.y+performance.now()*0.002)*0.09)*8*dt; } if (enemy.attackCooldown>0) enemy.attackCooldown-=dt; if (dist < enemy.radius + player.radius + 6 && enemy.attackCooldown<=0){ player.hp -= enemy.damage; enemy.attackCooldown = 1.1; createParticles(player.x,player.y,'#f87171',10); setMessage('受到攻擊！') } }
  for (let i=enemies.length-1;i>=0;i--) if (enemies[i].dead) enemies.splice(i,1);
}

export function drawEnemies(ctx){ for (const enemy of enemies){ ctx.save(); ctx.fillStyle = enemy.color; ctx.beginPath(); ctx.arc(enemy.x,enemy.y,enemy.radius,0,Math.PI*2); ctx.fill(); ctx.fillStyle='rgba(15,23,42,0.7)'; ctx.fillRect(enemy.x-18,enemy.y-enemy.radius-12,36,6); ctx.fillStyle='#22c55e'; ctx.fillRect(enemy.x-18,enemy.y-enemy.radius-12,(enemy.hp/enemy.maxHp)*36,6); ctx.restore(); } }
