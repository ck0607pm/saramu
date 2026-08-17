export class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.radius = 18; this.speed = 180;
    this.maxHp = 100; this.hp = 100; this.gold = 0;
    this.facingX = 1; this.facingY = 0;
    this.attackCooldown = 0; this.dashCooldown = 0; this.healCooldown = 0;
    this.activeSlot = 0; this.equipped = []; this.skillLibrary = []; this.skillLevels = {};
    this.dashTime = 0; this.dashDirX = 1; this.dashDirY = 0; this.damageBonus = 0;
    this.areaIndex = 0; this.level = 1;
    this.absorbedColors = []; // 記錄吸收的敵人顏色
    this.baseColor = '#5eead4'; // 玩家選擇的基礎顏色
  }

  update(dt, keys) {
    let dx = 0, dy = 0;
    if (keys['w']||keys['arrowup']) dy -= 1;
    if (keys['s']||keys['arrowdown']) dy += 1;
    if (keys['a']||keys['arrowleft']) dx -= 1;
    if (keys['d']||keys['arrowright']) dx += 1;
    if (dx||dy){ const len = Math.hypot(dx,dy)||1; dx/=len; dy/=len; const boost = this.dashTime>0?1.8:1; this.x = Math.max(18, Math.min(960-18, this.x+dx*this.speed*boost*dt)); this.y = Math.max(18, Math.min(540-18, this.y+dy*this.speed*boost*dt)); this.facingX=dx; this.facingY=dy }
    if (this.attackCooldown>0) this.attackCooldown -= dt;
    if (this.dashCooldown>0) this.dashCooldown -= dt;
    if (this.healCooldown>0) this.healCooldown -= dt;
    if (this.dashTime>0){ this.dashTime -= dt; this.x = Math.max(18, Math.min(960-18, this.x+this.dashDirX*250*dt)); this.y = Math.max(18, Math.min(540-18, this.y+this.dashDirY*250*dt)); }
  }

  draw(ctx){ 
    ctx.save(); 
    // 計算史萊姆顏色：根據吸收的敵人顏色混合
    let slimeColor = '#5eead4'; // 預設青色
    if (this.absorbedColors.length > 0) {
      // 計算RGB平均值
      let r = 0, g = 0, b = 0;
      for (const hexColor of this.absorbedColors) {
        const rgb = parseInt(hexColor.slice(1), 16);
        r += (rgb >> 16) & 255;
        g += (rgb >> 8) & 255;
        b += rgb & 255;
      }
      const count = this.absorbedColors.length;
      r = Math.round(r / count);
      g = Math.round(g / count);
      b = Math.round(b / count);
      slimeColor = `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
    }
    ctx.fillStyle = slimeColor; 
    ctx.beginPath(); 
    ctx.arc(this.x,this.y,this.radius,0,Math.PI*2); 
    ctx.fill(); 
    if (this.facingX||this.facingY){ 
      ctx.strokeStyle='#d1fae5'; 
      ctx.lineWidth=3; 
      ctx.beginPath(); 
      ctx.moveTo(this.x,this.y); 
      ctx.lineTo(this.x+this.facingX*18,this.y+this.facingY*18); 
      ctx.stroke(); 
    } 
    ctx.restore(); 
  }

  addSkill(skillId){ if (!this.skillLibrary.includes(skillId)){ this.skillLibrary.push(skillId); this.skillLevels[skillId]=1; if (this.equipped.length<4) this.equipped.push(skillId); } else { this.skillLevels[skillId]=(this.skillLevels[skillId]||1)+1 } }
}
