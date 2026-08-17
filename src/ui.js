import {skillDefs} from './skills.js';
export function initUI(doc){
  return {
    hpText: doc.getElementById('hpText'),
    hpBar: doc.getElementById('hpBar'),
    areaText: doc.getElementById('areaText'),
    skillCount: doc.getElementById('skillCount'),
    goldText: doc.getElementById('goldText'),
    lootPanel: doc.getElementById('lootPanel'),
    lootList: doc.getElementById('lootList'),
    synthPanel: doc.getElementById('synthPanel'),
    synthList: doc.getElementById('synthList'),
    inventoryPanel: doc.getElementById('inventoryPanel'),
    inventoryList: doc.getElementById('inventoryList'),
    savePanel: doc.getElementById('savePanel'),
    message: doc.getElementById('message'),
    colorIndicator: doc.getElementById('colorIndicator'),
    slots: [doc.getElementById('slot1'),doc.getElementById('slot2'),doc.getElementById('slot3'),doc.getElementById('slot4')]
  };
}

export function updateHUD(ui, player){ 
  ui.hpText.textContent = `HP: ${Math.ceil(player.hp)} / ${player.maxHp}`; 
  ui.hpBar.style.width = `${(player.hp/player.maxHp)*100}%`; 
  ui.areaText.textContent = `Lv.${player.level} - ${String(player.areaIndex+1)}`; 
  ui.skillCount.textContent = player.skillLibrary.length; 
  ui.goldText.textContent = player.gold; 
  // 更新顏色指示器
  let slimeColor = player.baseColor || '#5eead4';
  if (player.absorbedColors && player.absorbedColors.length > 1) {
    let r = 0, g = 0, b = 0;
    for (const hexColor of player.absorbedColors) {
      const rgb = parseInt(hexColor.slice(1), 16);
      r += (rgb >> 16) & 255;
      g += (rgb >> 8) & 255;
      b += rgb & 255;
    }
    const count = player.absorbedColors.length;
    r = Math.round(r / count);
    g = Math.round(g / count);
    b = Math.round(b / count);
    slimeColor = `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
  }
  ui.colorIndicator.style.background = slimeColor;
  ui.slots.forEach((el,i)=>{ const sid = player.equipped[i]; if (sid){ el.innerHTML = `${i+1}<br>${skillDefs[sid].name}`; el.style.borderColor = skillDefs[sid].color } else { el.innerHTML = `${i+1}<br>空`; el.style.borderColor = 'rgba(96,165,250,0.5)' } }); 
}

export function setMessage(text, ui, duration=1400){ ui.message.textContent = text; ui.message.classList.add('show'); clearTimeout(setMessage.timer); setMessage.timer = setTimeout(()=>ui.message.classList.remove('show'), duration); }

export function showLootPanel(ui, choices, onChoose){ ui.lootList.innerHTML=''; choices.forEach(id=>{ const s=skillDefs[id]; const btn=document.createElement('button'); btn.className='loot-card'; btn.innerHTML=`<div class="name">${s.name}</div><div class="type">${s.type}</div><div class="desc">${s.desc}</div>`; btn.onclick=()=>{ onChoose(id); ui.lootPanel.classList.add('hidden'); }; ui.lootList.appendChild(btn); }); ui.lootPanel.classList.remove('hidden'); }

export function buildSynthesisPanel(ui, player, onSynthesize){ ui.synthList.innerHTML=''; const groups = {attack:[],speed:[],defense:[],heal:[]}; for(const id of player.skillLibrary){ const s=skillDefs[id]; if (s&&groups[s.type]) groups[s.type].push(id);} let any=false; for(const type of ['attack','speed','defense','heal']){ const arr = groups[type]; if(!arr.length) continue; any=true; const label=document.createElement('div'); label.style.gridColumn='1/-1'; label.style.fontWeight='700'; label.style.color='#dbeafe'; label.textContent=`${type.toUpperCase()} 類型`; ui.synthList.appendChild(label); for(const id of arr){ const s=skillDefs[id]; const btn=document.createElement('button'); btn.className='synth-card'; btn.innerHTML=`<div class="name">${s.name}</div><div class="type">${s.type}</div><div class="desc">${s.desc}</div>`; btn.onclick=()=>{ onSynthesize(id); }; ui.synthList.appendChild(btn); } } if(!any){ const none=document.createElement('div'); none.style.gridColumn='1/-1'; none.style.color='#cbd5e1'; none.textContent='目前沒有可合成的技能。'; ui.synthList.appendChild(none);} ui.synthPanel.classList.remove('hidden'); }

export function openInventory(ui, player, onChoose){ ui.inventoryList.innerHTML=''; for(const id of player.skillLibrary){ const s=skillDefs[id]; const btn=document.createElement('button'); btn.className='inventory-card'; btn.innerHTML=`<div class="name">${s.name}</div><div class="type">${s.type}</div><div class="desc">${s.desc}</div>`; btn.onclick=()=>{ onChoose(id); ui.inventoryPanel.classList.add('hidden'); }; ui.inventoryList.appendChild(btn); } ui.inventoryPanel.classList.remove('hidden'); }
