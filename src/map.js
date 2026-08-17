export function initMap(miniMapCanvas) {
  return {
    canvas: miniMapCanvas,
    ctx: miniMapCanvas.getContext('2d'),
    width: miniMapCanvas.width,
    height: miniMapCanvas.height
  };
}

export function drawMiniMap(map, player, enemies, gameCanvasWidth, gameCanvasHeight) {
  const ctx = map.ctx;
  const w = map.width;
  const h = map.height;
  
  // 清空
  ctx.fillStyle = 'rgba(10,15,25,0.9)';
  ctx.fillRect(0, 0, w, h);
  
  // 邊界
  ctx.strokeStyle = 'rgba(96,165,250,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, w, h);
  
  // 座標縮放因子
  const scaleX = w / gameCanvasWidth;
  const scaleY = h / gameCanvasHeight;
  
  // 繪製敵人（藍色點）
  ctx.fillStyle = '#93c5fd';
  for (const enemy of enemies) {
    if (!enemy.dead) {
      const x = enemy.x * scaleX;
      const y = enemy.y * scaleY;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  
  // 繪製玩家（青色大點）
  ctx.fillStyle = '#5eead4';
  const px = player.x * scaleX;
  const py = player.y * scaleY;
  ctx.beginPath();
  ctx.arc(px, py, 3, 0, Math.PI * 2);
  ctx.fill();
  
  // 繪製玩家方向指示
  ctx.strokeStyle = '#5eead4';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + (player.facingX || 1) * 6, py + (player.facingY || 0) * 6);
  ctx.stroke();
}
