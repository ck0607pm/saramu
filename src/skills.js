export const skillDefs = {
  slash:{id:'slash',name:'斬擊',type:'attack',damage:20,range:46,cooldown:0.35,color:'#fca5a5',desc:'近距離斬擊'},
  dash:{id:'dash',name:'突進',type:'speed',damage:12,range:72,cooldown:1.1,color:'#93c5fd',desc:'高速突進'},
  heal:{id:'heal',name:'治癒',type:'heal',heal:26,cooldown:2.2,color:'#86efac',desc:'恢復生命'},
  poison:{id:'poison',name:'毒液',type:'attack',damage:14,range:110,cooldown:1.5,color:'#a78bfa',desc:'持續傷害'},
  shell:{id:'shell',name:'殼甲',type:'defense',defense:2,cooldown:0,color:'#cbd5e1',desc:'防禦提升'},
  sting:{id:'sting',name:'刺針',type:'attack',damage:15,range:80,cooldown:0.8,color:'#f9a8d4',desc:'短刺'},
  glide:{id:'glide',name:'滑行',type:'speed',damage:0,cooldown:0.7,color:'#7dd3fc',desc:'移動加速'},
  attack_plus:{id:'attack_plus',name:'攻擊強化',type:'attack',damage:28,range:52,cooldown:0.3,color:'#fda4af',desc:'高階攻擊'},
  speed_plus:{id:'speed_plus',name:'速度強化',type:'speed',damage:18,range:80,cooldown:0.9,color:'#7dd3fc',desc:'高階速度'},
  heal_plus:{id:'heal_plus',name:'治癒強化',type:'heal',heal:36,cooldown:1.8,color:'#86efac',desc:'高階治癒'},
  defense_plus:{id:'defense_plus',name:'防禦強化',type:'defense',defense:4,cooldown:0,color:'#cbd5e1',desc:'高階防禦'},
  boss_core:{id:'boss_core',name:'Boss 核心',type:'attack',damage:35,range:90,cooldown:0.25,color:'#fbbf24',desc:'Boss 技能'}
};

export function performAttack(skill, player, enemies, createParticles, setMessage){
  const range = skill.range||50;
  for (const enemy of enemies){ if (enemy.dead) continue; const dist = Math.hypot(enemy.x-player.x, enemy.y-player.y); if (dist <= range + enemy.radius + 8){ enemy.hp -= (skill.damage||10) + player.damageBonus; createParticles(enemy.x,enemy.y,skill.color,12); if (enemy.hp<=0){ enemy.dead=true; player.gold+=10; setMessage('擊敗敵人！按 E 吞噬。') } } }
}

export function performDash(skill, player, enemies, createParticles, setMessage){ player.dashTime=0.18; player.dashDirX=player.facingX||1; player.dashDirY=player.facingY||0; createParticles(player.x,player.y,skill.color,12); for (const enemy of enemies){ if (enemy.dead) continue; const dist=Math.hypot(enemy.x-player.x, enemy.y-player.y); if (dist<=70){ enemy.hp -= skill.damage||10; if (enemy.hp<=0){ enemy.dead=true; player.gold+=12; setMessage('突進擊殺'); } } } }

export function performHeal(skill, player, createParticles, setMessage){ player.hp = Math.max(0, Math.min(player.maxHp, player.hp + (skill.heal||20))); createParticles(player.x,player.y,'#86efac',15); setMessage('治癒成功') }

export function tryAbsorbNearby(enemies, player){ const dead = enemies.filter(e=>e.dead); if (!dead.length) return null; dead.sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y)); const target = dead[0]; const pool = [...target.skillPool]; const choices=[]; while(choices.length<3 && pool.length>0){ const idx=Math.floor(Math.random()*pool.length); const s=pool.splice(idx,1)[0]; if(!choices.includes(s)) choices.push(s);} return choices }
