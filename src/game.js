import {Player} from './player.js';
import * as Enemies from './enemies.js';
import * as Skills from './skills.js';
import * as UI from './ui.js';
import * as Storage from './storage.js';
import * as Map from './map.js';
import * as GameState from './gameState.js';
import * as MenuUI from './menuUI.js';

// 初始化菜單和遊戲容器
const startMenuContainer = document.getElementById('startMenuContainer');
const gameWrap = document.getElementById('game-wrap');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let ui;
let map;

let currentDepth = 'shallow';
let playerColor = '#5eead4';
let gameState = GameState.GameState.INIT;

const player = new Player(canvas.width/2, canvas.height/2);
// initialize default skills
player.equipped = ['slash','dash','heal','poison']; 
player.skillLibrary = ['slash','dash','heal','poison']; 
player.skillLevels={slash:1,dash:1,heal:1,poison:1};

let AREA_CONFIGS = [];

let lastTime=0; 
const keys = {};

function createParticles(x,y,color,count=8){ for(let i=0;i<count;i++) particles.push({x,y,vx:(Math.random()*80-40),vy:(Math.random()*80-40),life:0.3+Math.random()*0.6,color,radius:2+Math.random()*4}); }
const particles = [];

function setMessage(text, t=1400){ UI.setMessage(text, ui, t); }

function spawnArea(){ const cfg = AREA_CONFIGS[player.areaIndex] || AREA_CONFIGS[AREA_CONFIGS.length-1]; Enemies.spawnAreaEnemies(cfg, player, currentDepth); ui.areaText.textContent = cfg.name; setMessage(`進入 ${cfg.name}`); }

function updateHUD(){ UI.updateHUD(ui, player); }

function useSkillSlot(index){ const sid = player.equipped[index]; if(!sid) return; const skill = Skills.skillDefs[sid]; if(!skill) return; if(skill.type==='attack'){ if(player.attackCooldown>0) return; player.attackCooldown = skill.cooldown; Skills.performAttack(skill, player, Enemies.enemies, createParticles, setMessage); } else if(skill.type==='speed'){ if(player.dashCooldown>0) return; player.dashCooldown = skill.cooldown; Skills.performDash(skill, player, Enemies.enemies, createParticles, setMessage); } else if(skill.type==='heal'){ if(player.healCooldown>0) return; player.healCooldown = skill.cooldown; Skills.performHeal(skill, player, createParticles, setMessage); } else if(skill.type==='defense'){ player.hp = Math.max(0, Math.min(player.maxHp, player.hp+10)); }
}

function tryAbsorb(){ const choices = Skills.tryAbsorbNearby(Enemies.enemies, player); if(!choices){ setMessage('附近沒有可吞噬目標'); return; } const dead = Enemies.enemies.filter(e=>e.dead); dead.sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y)); const target = dead[0]; if(target && target.color){ player.absorbedColors.push(target.color); if(player.absorbedColors.length > 10) player.absorbedColors.shift(); } UI.showLootPanel(ui, choices, (id)=>{ player.addSkill(id); updateHUD(); }); }

function checkAreaProgress(){ if(Enemies.enemies.length===0){ if(player.areaIndex < AREA_CONFIGS.length-1){ player.areaIndex +=1; player.level +=1; player.damageBonus +=2; spawnArea(); setMessage(`進入下一區：${AREA_CONFIGS[player.areaIndex].name}`); } else { setMessage('已通過所有區域，重置進度'); player.areaIndex = 0; player.level = 1; player.damageBonus = 0; spawnArea(); } } }

function update(dt){ player.update(dt, keys); Enemies.updateEnemies(dt, player, createParticles, setMessage); // particles
 for(let i=particles.length-1;i>=0;i--){ const p=particles[i]; p.x+=p.vx*dt; p.y+=p.vy*dt; p.life-=dt; if(p.life<=0) particles.splice(i,1);} if(player.hp<=0){ player.hp = player.maxHp; player.x = canvas.width/2; player.y = canvas.height/2; setMessage('重生於入口'); } updateHUD(); checkAreaProgress(); }

function draw(){ const cfg = AREA_CONFIGS[player.areaIndex]||AREA_CONFIGS[0]; ctx.fillStyle = cfg.bg; ctx.fillRect(0,0,canvas.width,canvas.height); Enemies.drawEnemies(ctx); for(const p of particles){ ctx.save(); ctx.globalAlpha = Math.max(0,p.life*1.6); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x,p.y,p.radius,0,Math.PI*2); ctx.fill(); ctx.restore(); } player.draw(ctx); Map.drawMiniMap(map, player, Enemies.enemies, canvas.width, canvas.height); }

function gameLoop(ts){ const dt = Math.min((ts-lastTime)/1000 || 0.016, 0.033); lastTime = ts; update(dt); draw(); requestAnimationFrame(gameLoop); }

// 初始化遊戲
spawnArea();
updateHUD();
requestAnimationFrame(gameLoop);
window.addEventListener('keydown',(e)=>{ keys[e.key.toLowerCase()] = true; if([' ','j','1','2','3','4','e','c','i','m'].includes(e.key.toLowerCase())) e.preventDefault(); if(e.key==='1') player.activeSlot=0; if(e.key==='2') player.activeSlot=1; if(e.key==='3') player.activeSlot=2; if(e.key==='4') player.activeSlot=3; if(e.key===' '||e.key.toLowerCase()==='j') useSkillSlot(player.activeSlot); if(e.key.toLowerCase()==='e') tryAbsorb(); if(e.key.toLowerCase()==='c') UI.buildSynthesisPanel(ui, player, (idA)=>{ if(!window._synth){ window._synth=[idA]; setMessage('選擇第一項，請再點選第二項'); } else { const id1=window._synth[0]; setMessage('嘗試合成'); const a=id1,b=idA; const sa=Skills.skillDefs[a], sb=Skills.skillDefs[b]; if(sa.type!==sb.type){ setMessage('不同類型無法合成'); } else { const synthesisMap={attack:'attack_plus',speed:'speed_plus',heal:'heal_plus',defense:'defense_plus'}; const rid=synthesisMap[sa.type]; if(rid){ player.skillLibrary = player.skillLibrary.filter(s=>s!==a && s!==b); player.equipped = player.equipped.filter(s=>s!==a && s!==b); player.addSkill(rid); setMessage(`合成成功：${sa.name}+${sb.name}→${Skills.skillDefs[rid].name}`); } } window._synth=null; UI.synthPanel.classList.add('hidden'); updateHUD(); } }); if(e.key.toLowerCase()==='i') UI.openInventory(ui, player, (id)=>{ if(player.equipped.length<4) player.equipped.push(id); else player.equipped[player.activeSlot]=id; updateHUD(); }); if(e.key.toLowerCase()==='m') UI.openInventory(ui, player, ()=>{}); });

window.addEventListener('keyup',(e)=>{ keys[e.key.toLowerCase()] = false; });

document.getElementById('saveBtn')?.addEventListener('click',()=>{ Storage.saveGame(player); setMessage('已儲存'); });
document.getElementById('loadBtn')?.addEventListener('click',()=>{ if(Storage.loadGame(player)){ setMessage('載入成功'); updateHUD(); spawnArea(); } else setMessage('無存檔'); });

// 菜單系統
function initMenu() {
  const { startMenu, container } = MenuUI.createMenuUI(document);
  startMenuContainer.appendChild(startMenu);
  
  MenuUI.showColorSelection(container, document, (color) => {
    playerColor = color;
    player.baseColor = color;
    player.absorbedColors = [color];
    MenuUI.showDepthSelection(container, document, (depth) => {
      startGame(depth, color);
    });
  });
}

function startGame(depth, color) {
  currentDepth = depth;
  playerColor = color;
  player.baseColor = color;
  
  // 根據深度設置AREA_CONFIGS
  const depthConfig = GameState.DepthLevels[depth];
  AREA_CONFIGS = [
    { name: `${depthConfig.name} 區域 1`, enemyCount: depthConfig.enemyCountPerArea, bg: depthConfig.color, boss: false },
    { name: `${depthConfig.name} 區域 2`, enemyCount: Math.floor(depthConfig.enemyCountPerArea * 1.3), bg: depthConfig.color, boss: false },
    { name: `${depthConfig.name} 區域 3 - ${depthConfig.name}首領`, enemyCount: Math.floor(depthConfig.enemyCountPerArea * 1.5), bg: depthConfig.color, boss: true }
  ];
  
  player.areaIndex = 0;
  player.level = depthConfig.minLevel;
  player.damageBonus = Math.floor((depthConfig.minLevel - 1) * 2);
  
  // 隱藏菜單，顯示遊戲
  startMenuContainer.style.display = 'none';
  gameWrap.style.display = 'block';
  
  // 初始化UI
  ui = UI.initUI(document);
  const miniMapCanvas = document.getElementById('miniMap');
  map = Map.initMap(miniMapCanvas);
  
  // 開始遊戲
  spawnArea();
  updateHUD();
  requestAnimationFrame(gameLoop);
  
  // 綁定事件監聽
  bindGameEvents();
}

function bindGameEvents() {
  window.addEventListener('keydown',(e)=>{ keys[e.key.toLowerCase()] = true; if([' ','j','1','2','3','4','e','c','i','m'].includes(e.key.toLowerCase())) e.preventDefault(); if(e.key==='1') player.activeSlot=0; if(e.key==='2') player.activeSlot=1; if(e.key==='3') player.activeSlot=2; if(e.key==='4') player.activeSlot=3; if(e.key===' '||e.key.toLowerCase()==='j') useSkillSlot(player.activeSlot); if(e.key.toLowerCase()==='e') tryAbsorb(); if(e.key.toLowerCase()==='c') UI.buildSynthesisPanel(ui, player, (idA)=>{ if(!window._synth){ window._synth=[idA]; setMessage('選擇第一項，請再點選第二項'); } else { const id1=window._synth[0]; setMessage('嘗試合成'); const a=id1,b=idA; const sa=Skills.skillDefs[a], sb=Skills.skillDefs[b]; if(sa.type!==sb.type){ setMessage('不同類型無法合成'); } else { const synthesisMap={attack:'attack_plus',speed:'speed_plus',heal:'heal_plus',defense:'defense_plus'}; const rid=synthesisMap[sa.type]; if(rid){ player.skillLibrary = player.skillLibrary.filter(s=>s!==a && s!==b); player.equipped = player.equipped.filter(s=>s!==a && s!==b); player.addSkill(rid); setMessage(`合成成功：${sa.name}+${sb.name}→${Skills.skillDefs[rid].name}`); } } window._synth=null; UI.synthPanel.classList.add('hidden'); updateHUD(); } }); if(e.key.toLowerCase()==='i') UI.openInventory(ui, player, (id)=>{ if(player.equipped.length<4) player.equipped.push(id); else player.equipped[player.activeSlot]=id; updateHUD(); }); if(e.key.toLowerCase()==='m') UI.openInventory(ui, player, ()=>{}); });

  window.addEventListener('keyup',(e)=>{ keys[e.key.toLowerCase()] = false; });

  document.getElementById('saveBtn')?.addEventListener('click',()=>{ Storage.saveGame(player); setMessage('已儲存'); });
  document.getElementById('loadBtn')?.addEventListener('click',()=>{ if(Storage.loadGame(player)){ setMessage('載入成功'); updateHUD(); spawnArea(); } else setMessage('無存檔'); });
}

// 啟動菜單
initMenu();