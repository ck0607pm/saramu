import { ColorPalette, DepthLevels } from './gameState.js';

export function createMenuUI(doc) {
  const startMenu = doc.createElement('div');
  startMenu.id = 'startMenu';
  startMenu.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: linear-gradient(180deg, #0f172a, #111827);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    color: #e5e7eb;
    font-family: Arial, sans-serif;
  `;

  const container = doc.createElement('div');
  container.style.cssText = `
    text-align: center;
    background: rgba(15, 23, 42, 0.95);
    border: 2px solid rgba(148, 163, 184, 0.4);
    border-radius: 10px;
    padding: 40px;
    max-width: 600px;
    max-height: 80vh;
    overflow-y: auto;
  `;

  const title = doc.createElement('h1');
  title.textContent = '《史萊姆吞噬者》';
  title.style.cssText = 'color: #5eead4; margin: 0 0 10px 0; font-size: 32px;';
  container.appendChild(title);

  const subtitle = doc.createElement('p');
  subtitle.textContent = '唯一的史萊姆，洞穴中的主宰';
  subtitle.style.cssText = 'color: #94a3b8; margin: 0 0 30px 0; font-size: 14px;';
  container.appendChild(subtitle);

  startMenu.appendChild(container);
  return { startMenu, container };
}

export function showColorSelection(container, doc, onColorSelect) {
  container.innerHTML = '';

  const title = doc.createElement('h2');
  title.textContent = '選擇你的史萊姆顏色';
  title.style.cssText = 'color: #5eead4; margin: 0 0 20px 0;';
  container.appendChild(title);

  const colorGrid = doc.createElement('div');
  colorGrid.style.cssText = `
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    margin: 20px 0;
  `;

  ColorPalette.forEach(color => {
    const colorBtn = doc.createElement('button');
    colorBtn.style.cssText = `
      background: linear-gradient(135deg, ${color.hex}, ${color.hex}dd);
      border: 2px solid rgba(96, 165, 250, 0.6);
      border-radius: 8px;
      padding: 15px;
      cursor: pointer;
      color: #e5e7eb;
      font-size: 12px;
      transition: all 0.2s;
    `;
    colorBtn.innerHTML = `
      <div style="width: 40px; height: 40px; background: ${color.hex}; border-radius: 50%; margin: 0 auto 8px; border: 2px solid #fff;"></div>
      <div style="font-weight: bold;">${color.name}</div>
      <div style="font-size: 11px; color: #cbd5e1;">${color.desc}</div>
    `;
    colorBtn.onmouseover = () => {
      colorBtn.style.background = `linear-gradient(135deg, ${color.hex}, ${color.hex}ff)`;
      colorBtn.style.borderColor = 'rgba(96, 165, 250, 1)';
    };
    colorBtn.onmouseout = () => {
      colorBtn.style.background = `linear-gradient(135deg, ${color.hex}, ${color.hex}dd)`;
      colorBtn.style.borderColor = 'rgba(96, 165, 250, 0.6)';
    };
    colorBtn.onclick = () => onColorSelect(color.hex);
    colorGrid.appendChild(colorBtn);
  });

  container.appendChild(colorGrid);
}

export function showDepthSelection(container, doc, onDepthSelect) {
  container.innerHTML = '';

  const title = doc.createElement('h2');
  title.textContent = '選擇起始地點';
  title.style.cssText = 'color: #5eead4; margin: 0 0 20px 0;';
  container.appendChild(title);

  const depthGrid = doc.createElement('div');
  depthGrid.style.cssText = `
    display: flex;
    flex-direction: column;
    gap: 15px;
    margin: 20px 0;
  `;

  const depthOrder = [
    { ...DepthLevels.SHALLOW, icon: '🌱', desc: '安全的洞穴淺層，初級生物棲息地' },
    { ...DepthLevels.MIDDLE, icon: '⛏️', desc: '危險的中層洞穴，中級挑戰' },
    { ...DepthLevels.DEEP, icon: '🐉', desc: '致命的深層洞穴，只有強者的戰場' }
  ];

  depthOrder.forEach(depth => {
    const depthBtn = doc.createElement('button');
    depthBtn.style.cssText = `
      background: rgba(59, 130, 246, 0.15);
      border: 2px solid rgba(96, 165, 250, 0.6);
      border-radius: 8px;
      padding: 15px;
      cursor: pointer;
      color: #e5e7eb;
      font-size: 14px;
      transition: all 0.2s;
      text-align: left;
    `;
    depthBtn.innerHTML = `
      <div style="font-size: 24px; margin-bottom: 5px;">${depth.icon}</div>
      <div style="font-weight: bold; color: #93c5fd;">${depth.name}（Lv.${depth.minLevel}～${depth.maxLevel}）</div>
      <div style="font-size: 12px; color: #cbd5e1; margin-top: 5px;">${depth.desc}</div>
    `;
    depthBtn.onmouseover = () => {
      depthBtn.style.background = 'rgba(59, 130, 246, 0.25)';
      depthBtn.style.borderColor = 'rgba(96, 165, 250, 1)';
    };
    depthBtn.onmouseout = () => {
      depthBtn.style.background = 'rgba(59, 130, 246, 0.15)';
      depthBtn.style.borderColor = 'rgba(96, 165, 250, 0.6)';
    };
    depthBtn.onclick = () => onDepthSelect(depth.id);
    depthGrid.appendChild(depthBtn);
  });

  container.appendChild(depthGrid);
}
