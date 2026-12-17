# TODO — GitHub Issue 核對與缺漏清單

> - **核對日期**：2026-12-17
> - **比對基準**：`main` @ `fb9ee47`（已合併 [PR #2](https://github.com/ck0607pm/saramu/pull/2)）；**目前實作分支**：`feat/p1-core-systems`
> - **來源 Issue**：[Issue #1：關於增加與改進](https://github.com/ck0607pm/saramu/issues/1)（`OPEN`，由 `@ck0607pm` 建立於 `2026-12-10`，0 則留言；目前 repo 僅此 1 筆 Issue，無其他 Open/Closed Issue）
> - **備註**：目前本機 `gh` 權杖缺少 `read:project` 權限，本次僅核對 GitHub Issues 與 PR，未讀取 GitHub Projects。

---

## 關鍵發現

1. **Issue #1 是新版 `GAME_SPEC.md` 加上文末擴充缺口**：本 repo 的 [`GAME_SPEC.md`](GAME_SPEC.md) 仍停留在舊版，因此缺漏分為兩類——**「已寫入 Issue #1 主體但 `main` 尚未實作／規則已變更的項目」**，以及**「文末明確標註未實作的中長期規劃」**。
2. **最大阻塞項（缺規格資料）**：Issue #1 兩度註明「效果與條件見 `SKILLS.md`」，但本 repo（含所有分支與歷史紀錄）的 [`SKILLS.md`](SKILLS.md) 仍是舊版 7 法術／9 被動，**完全缺少 14 種神級天賦（七宗罪／七美德）與 17 種融合配方（含融合魔彈、穿甲魔彈）的完整定義**。
3. **`main` 已有部分進度領先或異於 Issue #1**：
   - **音樂與音效**：Issue #1 仍寫「待後續裁決」，但 PR #2（`6b021b8`）已實作探索／戰鬥循環配樂（`assets/explore.wav`、`assets/battle.wav`）、Web Audio 合成音效（`src/audio.js`）與獨立設定 `saramu_preferences`（`src/preferences.js`）。
   - **畫布縮放**：Issue #1 沿用舊規格「以可用空間的整數倍等比例放大」，但 `61d6aee` 已改為等比例填滿容器 `width: min(100cqw, calc(100cqh * 16 / 9))`（`src/styles.css`）。
   - **其餘既有增強**：藥水回復預覽（`61d6aee`）、首房操作提示與重設（`6b021b8`）。

---

## 狀態總覽

| 項目 | 狀態 | 備註 |
|---|---|---|
| 初始地圖（整備空間）與主選單文案 | 已完成（`feat/p1-core-systems`） | 主選單改「前往初始地圖」，中央魔法陣與單一黑洞，進入才開戰 |
| 房內清場直接生成 3 個採集晶芽 | 已完成（`feat/p1-core-systems`） | 第 1–4 房清場直接生成 3 顆晶芽，已移除 `grove` 與綠／藍門 |
| 勝利雙結局（守護／蛋破裂） | 已完成（`feat/p1-core-systems`） | 持久記錄 `towerOutcome`，結算顯示「守護結局」或「蛋破裂結局」 |
| 死亡立即回歸初始地圖 | 已完成（`feat/p1-core-systems`） | 歸零無替身時立即重置回初始地圖並寫入新快照，保留永久資料 |
| 系統面板整合與「新手說明」分頁 | 已完成（`feat/p1-core-systems`） | 統一「系統」文案、新增 4 段「新手說明」分頁、全分頁固定高度不跳動 |
| 自動配點（開關＋1–6 能力順序輪流） | 已完成（`feat/p1-core-systems`） | 升級自動分配 1 點，支援新增／移除／排序並永久保存 |
| 一般被動重構（4 種單槽綁定指定攻擊法術） | 已完成（`feat/p1-core-systems`） | 保留追蹤／迴旋／反彈／裂變，單槽綁定指定攻擊法術（排除療癒術） |
| 一般反彈改為牆壁與敵人共用 5 次 | 已完成（`feat/p1-core-systems`） | 牆壁與敵人共用 5 次計數，保留 `bounceEnemies: false` 供融合反彈擴充 |
| 基礎攻擊法術重複合成升級（每級 +20%） | 已完成（`feat/p1-core-systems`） | 7 種法術皆可重複強化，攻擊法術線性 `+20%`、療癒術 `+8` |
| 敵人暈眩（與燃燒等持續傷害） | 已完成（`feat/p1-core-systems`） | `stun` 暫停移動與攻擊，`poison`／`burn` 照常生效並具視覺與存檔 |
| 融合配方與融合魔彈（17 種、含穿甲魔彈） | 未實作（缺規格） | 需先補齊 `SKILLS.md` 配方與效果 |
| 神級天賦（七宗罪／七美德共 14 種） | 未實作（缺規格） | Issue #1 僅提及貪婪、慷慨兩項經濟交互 |
| 存檔格式擴充與舊版一般被動遷移 | 已完成（`feat/p1-core-systems`） | 升級 `VERSION = 2`，支援 v1→v2 遷移並捨棄舊版一般被動欄位 |
| 冷卻進度條與介面防跳動（額外需求） | 已完成（`feat/p1-core-systems`） | 法術快捷欄以原生 `<progress>` 顯示冷卻，HUD／面板零跳動 |
| 音樂與音效 | 已完成 | 已於 PR #2 實作（Issue #1 文案未同步） |
| 100 層塔／光闇塔、3–5 元素、新地形、新敵人、首領 | 待規劃 | 需先在 `docs/規劃中/` 定義規格 |
| 手機與其他輸入平台 | 待裁決 | 目前僅有基本窄螢幕 CSS 與點擊移動 |

---

## P0｜阻塞項：補齊缺失規格與待確認決策

> 建議先完成本區，再開始 P2 與跨模組存檔改動。

- [ ] **補齊 14 種神級天賦規格**（寫入 [`SKILLS.md`](SKILLS.md)）
  - 確認「七宗罪」與「七美德」各 7 種的正式名稱、獨立解鎖條件、完整效果與衝突／交互規則（Issue #1 僅提到：貪婪使擊殺金幣 `+10 → +15`、慷慨使素材售價 `1 → 2`）。
  - 確認「每局只能裝備一種」的細則：初始地圖整備時可否自由更換？進入戰鬥後是否鎖定？死亡回歸後是否清空裝備但保留已購買資格？
- [ ] **補齊 17 種融合配方規格**（寫入 [`SKILLS.md`](SKILLS.md)）
  - 確認 17 種攻擊法術的名稱、所需成分法術、魔力消耗、冷卻、基礎傷害、射程、飛速與特殊效果（含「穿甲魔彈」、以及是否觸發暈眩／燃燒等異常狀態）。
  - 確認「融合魔彈」的隨機名稱池與隨機效果池（含隨機反彈保留 2 次）。
- [ ] **確認以下規格細節**（`feat/p1-core-systems` 已先採行括號內預設實作，若需調整可再修改）
  - **畫布縮放**：維持 `61d6aee` 的等比例填滿容器（預設保留），或改回 Issue #1 所述的「整數倍縮放」？
  - **重複合成傷害公式**：每級提高 20% 採線性 `base × (1 + 0.2 × (lv - 1))`（預設）或複利 `base × 1.2^(lv - 1)`？`+20%` 僅作用於基礎傷害、不含力量加值（預設）。
  - **自動配點邊界**：開啟時若玩家已有未分配能力點，是否立即自動分配，或僅於下次升級起生效（預設）？
  - **舊版一般被動遷移**：Issue #1 寫「舊版一般被動欄位遷移時會捨棄，已購買的新被動可永久保留」——目前依字面將 v1 舊版 `passives` 欄位全數捨棄（預設），確認是否需改為保留舊檔中同名的 4 種。
  - **穿甲魔彈瞄準**：`aim()` 鎖定目標時是否也無視房內障礙物，僅受房間邊界阻擋？（P2 實作時確認）
  - **第 5 房採集晶芽**：清完第 10 場直接勝利結算，目前僅第 1–4 房清場後生成房內晶芽（預設）。
- [ ] **待實作／確認後同步文件**
  - 更新 [`GAME_SPEC.md`](GAME_SPEC.md)（對齊 Issue #1，並反映 PR #2 音樂／音效與最終畫布縮放決策）。
  - 更新 [`SKILLS.md`](SKILLS.md)（4 種一般被動、重複合成規則、17 種融合配方、14 種神級天賦）。
  - 更新 [`README.md`](README.md)（主選單文案、初始地圖、移除獨立採集區、系統面板與新手說明）。

---

## P1｜核心流程與系統缺口（已完成於 `feat/p1-core-systems`）

### 1. 主選單與初始地圖（整備空間）
- [x] 主選單按鈕「開始冒險」改為「前往初始地圖」，並同步調整副標與覆蓋確認文案（[`index.html`](index.html)、[`src/ui.js`](src/ui.js)）。
- [x] 新增初始地圖定義：無敵人、不啟動波次，中央繪製魔法陣，場上僅配置一個黑洞入口（[`src/map.js`](src/map.js)、[`src/render.js`](src/render.js)、[`src/roomArt.js`](src/roomArt.js)）。
- [x] 修改 `newAdventure()` 與 `stepAdventure()`：新局先進入初始地圖階段，可自由移動並開啟系統面板整備（合成、購藥、買一般被動、賣素材、配裝；配方／天賦待 P2 補齊）；走進黑洞後進入第 1 房開始戰鬥並立即觸發存檔（[`src/gameState.js`](src/gameState.js)、[`src/game.js`](src/game.js)）。
- [x] 初始地圖 HUD 顯示提示：「穿過右側黑洞開始冒險」（並顯示整備空間／準備階段），音樂場景維持 `explore`（[`src/ui.js`](src/ui.js)、[`src/game.js`](src/game.js)）。

### 2. 房內清場採集晶芽（移除獨立採集區）
- [x] 第 1–4 房清場後，直接在**當前戰鬥房內**生成 3 個一次性發光晶芽（座標確保落在各房型可行走地磚，且不與障礙、蛋、玩家或右側黑洞重疊），走近即可拾取 1 份隨機元素素材（[`src/gameState.js`](src/gameState.js)、[`src/map.js`](src/map.js)）。
- [x] 調整繪製與拾取邏輯：清場狀態直接渲染與拾取房內晶芽，右側主線紫色黑洞維持開啟（[`src/render.js`](src/render.js)、[`src/gameState.js`](src/gameState.js)）。
- [x] 移除獨立安全採集區 `grove`、左下綠門 `GATHER_GATE` 與淺藍返回門 `RETURN_GATE` 及其閘門標籤與狀態提示（[`src/map.js`](src/map.js)、[`src/gameState.js`](src/gameState.js)、[`src/render.js`](src/render.js)、[`src/ui.js`](src/ui.js)、[`index.html`](index.html)）。

### 3. 勝利雙結局與死亡回歸初始地圖
- [x] 在冒險狀態中持久化記錄守塔房結果（`towerOutcome`: `survived`／`broken`），避免離開守塔房後遺失（[`src/gameState.js`](src/gameState.js)、[`src/storage.js`](src/storage.js)）。
- [x] 勝利結算畫面（`#results`）依守塔房蛋狀態顯示「守護結局」或「蛋破裂結局」，並於保留項目列出「融合配方」（[`src/ui.js`](src/ui.js)、[`index.html`](index.html)）。
- [x] 生命歸零且無替身時，改為**立即死亡回歸初始地圖**（不進失敗結算頁）：結束本局並重置角色等級、經驗、能力點、已配屬性、法術、配裝、裝備中的天賦／被動、護盾與替身；保留金幣、素材、融合配方、已購買一般被動與神級天賦、神級條件紀錄、最高完成場數、鍵位與自動配點設定，並**自動建立初始地圖快照**寫入 `localStorage`（[`src/gameState.js`](src/gameState.js)、[`src/game.js`](src/game.js)）。
- [x] 死亡回歸時提供明確的畫面通知（與音效），讓玩家知曉已死亡回歸且永久資料已保留（[`src/game.js`](src/game.js)、[`src/audio.js`](src/audio.js)）。

### 4. 系統面板整合與「新手說明」分頁
- [x] 將「暫停／冒險暫停／暫停選單」文案統一調整為「系統」面板（[`index.html`](index.html)、[`src/ui.js`](src/ui.js)），維持 `Esc` 開關與暫停／繼續、`I`/`C`/`M` 直開配裝／合成／存檔。
- [x] 在系統面板新增「新手說明」分頁，內容涵蓋：**移動施法**、**整備**、**戰鬥流程**與**死亡回歸**（[`index.html`](index.html)、[`src/ui.js`](src/ui.js)）。

### 5. 自動配點系統
- [x] 在永久資料 `progress` 新增自動配點設定：開關（boolean）、自訂順序（1–6 個能力 ID，不重複）、輪流游標位置，並於變更時自動存檔（[`src/storage.js`](src/storage.js)、[`src/game.js`](src/game.js)）。
- [x] 升級獲得能力點時：若自動配點開啟且順序非空，每次升級自動分配 1 點（只設 1 項固定配該能力；多項依序輪流並更新游標）；關閉時維持手動配點（[`src/player.js`](src/player.js)、[`src/gameState.js`](src/gameState.js)）。
- [x] 在系統面板「能力」分頁加入自動配點開關與 1–6 項能力順序編輯 UI（新增／移除／調整順序，順序為空時停用自動配點）（[`src/ui.js`](src/ui.js)、[`src/game.js`](src/game.js)、[`src/styles.css`](src/styles.css)）。

### 6. 基礎法術重複合成升級
- [x] 解除攻擊法術已持有即停用合成的限制，允許所有基礎攻擊法術重複支付元素素材再次合成；療癒術維持每級 `+8` 治療量（[`src/skills.js`](src/skills.js)）。
- [x] 施放攻擊法術時依 `player.spells[id]` 等級計算基礎傷害（每級 `+20%`），不改變原有效果（[`src/combat.js`](src/combat.js)）。
- [x] 更新合成面板與配裝面板顯示各法術等級（`Lv.N`）、下一級傷害／治療量與「強化」按鈕文字（[`src/ui.js`](src/ui.js)）。

### 7. 敵人異常狀態：暈眩（與燃燒等持續傷害）
- [x] 敵人資料結構新增 `stun`（暈眩）與 `burn`（燃燒，`BURN_DPS = 4`）計時欄位（[`src/enemies.js`](src/enemies.js)）。
- [x] `updateEnemies()` 支援暈眩判定：暈眩期間暫停移動與攻擊（含攻擊冷卻），但燃燒／中毒等持續傷害仍照常生效（[`src/enemies.js`](src/enemies.js)）。
- [x] 補上暈眩／燃燒的視覺回饋（血條配色與頭上像素星芒／火星）與存檔序列化／驗證（[`src/render.js`](src/render.js)、[`src/storage.js`](src/storage.js)）。

### 8. 一般被動重構與反彈機制
- [x] 精簡一般被動商店與定義：僅保留 **追蹤（`homing`）、迴旋（`orbit`）、反彈（`bounce`）、裂變（`split`）** 4 種，每種 1000 金幣；移除舊版 5 種（強效、毒性、迅捷、節能、鐵壁）及其在戰鬥／減傷／耗魔／冷卻中的判斷（[`src/skills.js`](src/skills.js)、[`src/combat.js`](src/combat.js)、[`src/player.js`](src/player.js)）。
- [x] 將玩家被動欄位從「3 個全域槽」改為「**1 個一般被動＋指定套用的 1 種攻擊法術**」（排除療癒術），並更新配裝 UI（[`src/player.js`](src/player.js)、[`src/ui.js`](src/ui.js)、[`src/game.js`](src/game.js)）。
- [x] 施法時僅在「當前施放法術 === 指定攻擊法術」時套用該一般被動（[`src/combat.js`](src/combat.js)）。
- [x] 改寫一般反彈邏輯：**敵人與牆壁共用 5 次反彈計數**——投射物命中敵人時，若仍有反彈次數則彈向射程內最近無遮擋敵人或依入射法線反彈並消耗 1 次（含 `0.15s` 同目標防連擊）；`bounceEnemies: false` 保留僅牆壁反彈供 P2 融合魔彈沿用（[`src/combat.js`](src/combat.js)）。

### 9. 存檔格式升級與舊版遷移
- [x] 升級 `saramu_save` 版本為 `VERSION = 2`，並在 `readSave()` 實作 v1 → v2 遷移（[`src/storage.js`](src/storage.js)）：
  - 保留既有金幣、素材、最高完成場數、鍵位；補上新欄位預設值（`recipes`、`talents`、`talentStats`、`autoAllocate`）。
  - 捨棄舊版一般被動欄位（含進行中冒險的舊 `player.passives`）。
  - 若為無法讀取的未知版本或損毀資料，維持原本「保留原始資料不覆寫」行為。
- [x] 擴充 `validProgress()` 與 `validRun()` 驗證所有 P1 新欄位：初始地圖階段、守塔結局、單槽一般被動與綁定法術、冷卻上限、房內採集點（移除 `safe`／`grove.visited`）、敵人暈眩與燃燒狀態、自動配點設定（融合魔彈與非空神級天賦待 P2 擴充）。
- [x] 確認保存時機涵蓋「進入戰鬥（穿過初始地圖黑洞）」、自動配點設定變更與死亡回歸（融合與天賦購買／裝備待 P2 加入）（[`src/game.js`](src/game.js)）。

### 10. 冷卻進度條與介面防跳動（額外需求）
- [x] 法術快捷欄冷卻改以原生 `<progress class="cooldown-bar">` 進度條顯示（搭配 `attackCooldownMax`／`healCooldownMax` 反映共用冷卻比例），移除倒數秒數文字（[`src/player.js`](src/player.js)、[`src/combat.js`](src/combat.js)、[`src/ui.js`](src/ui.js)、[`src/styles.css`](src/styles.css)）。
- [x] 消除介面跳動：`#battle-guide` 改為戰場內浮層、`#save-status` 改為絕對定位、`#shield-row` 以 `visibility: hidden` 預留高度、`.spell-slot` 固定尺寸與 `contain`、`.objectives`／數值採 `tabular-nums` 與固定欄寬、`#management[open]` 全分頁固定高度與捲動（[`index.html`](index.html)、[`src/styles.css`](src/styles.css)）。

---

## P2｜依賴 P0 規格之核心系統

### 1. 融合配方與融合魔彈系統（17 種）
- [ ] 在 `src/skills.js` 定義 17 種攻擊法術融合配方（每張 500 金幣）與融合魔彈隨機效果池。
- [ ] 商店新增「融合配方」分類分頁（`index.html`、`src/ui.js`、`src/game.js`）：購買後永久解鎖並寫入 `progress`。
- [ ] 合成面板新增「融合」區塊：檢查「已購買該配方」且「本局已學會所需成分法術」；**不消耗成分法術或額外素材**；重複融合每級提高 20% 基礎傷害且不改變效果（[`src/skills.js`](src/skills.js)、[`src/ui.js`](src/ui.js)）。
- [ ] 實作「融合魔彈」首次融合隨機決定並固定名稱與效果（寫入冒險快照），重複融合僅升級傷害不改效果；其隨機效果作為該法術自身特性保留（含 2 次反彈）。
- [ ] 實作「穿甲魔彈」碰撞：利用 `room.grid` 已區分的邊界（`1`）與房內障礙（`2`），讓穿甲魔彈可穿過房內障礙但仍被房間邊界阻擋（[`src/map.js`](src/map.js)、[`src/combat.js`](src/combat.js)）。
- [ ] 實作其餘融合法術特殊效果，並補齊對應像素圖示／投射物渲染與施法音效（[`src/combat.js`](src/combat.js)、[`src/render.js`](src/render.js)、[`src/audio.js`](src/audio.js)、[`tools/draw-art.py`](tools/draw-art.py)）。

### 2. 神級天賦系統（七宗罪與七美德共 14 種）
- [ ] 定義 14 種神級天賦資料（售價 9999 金幣）、解鎖條件檢查函式與永久條件進度紀錄（[`src/skills.js`](src/skills.js)、[`src/storage.js`](src/storage.js)）。
- [ ] 在戰鬥、經濟與冒險事件中掛載 14 種解鎖條件追蹤並持久化（[`src/gameState.js`](src/gameState.js)、[`src/game.js`](src/game.js)）。
- [ ] 商店新增「神級天賦」分類分頁：顯示解鎖條件與進度，達成後才允許以 9999 金幣購買並永久保留（[`index.html`](index.html)、[`src/ui.js`](src/ui.js)、[`src/game.js`](src/game.js)）。
- [ ] 配裝面板新增「神級天賦」裝備欄（每局限裝備一種），並於死亡回歸或新局重置（[`src/player.js`](src/player.js)、[`src/ui.js`](src/ui.js)）。
- [ ] 實作 14 種天賦效果，包含 Issue #1 已明示之交互：
  - **貪婪**：擊殺金幣 `+10` → `+15`（[`src/gameState.js`](src/gameState.js)）。
  - **慷慨**：素材每份售價 `1` → `2` 金幣，並更新商店顯示（[`src/skills.js`](src/skills.js)、[`src/ui.js`](src/ui.js)）。
  - 其餘 12 種（依 P0 補齊後的 `SKILLS.md` 實作）。

---

## P3｜測試與驗證

- [x] 更新與擴充 P1 單元測試（[`tests/rules.test.js`](tests/rules.test.js)，21/21 通過）：
  - 初始地圖流程、進入黑洞開戰。
  - 房內清場 3 晶芽生成與拾取（不重疊障礙／蛋／入口）。
  - 勝利雙結局（守護／蛋破裂）與死亡回歸初始地圖快照。
  - 自動配點（單項固定、多項輪流、關閉手動、跨局保留）。
  - 基礎法術重複合成升級倍率與冷卻上限追蹤。
  - 4 種一般被動單槽綁定指定攻擊法術、牆壁與敵人共用 5 次反彈、`bounceEnemies: false` 僅牆壁反彈。
  - 敵人暈眩暫停移動攻擊但燃燒／中毒等持續傷害仍生效。
  - `saramu_save` v1 → v2 遷移（含舊版被動捨棄與未知版本保護）。
- [x] 更新瀏覽器驗收測試（[`tests/browser.test.js`](tests/browser.test.js)，Chromium／Firefox／WebKit 10/10 通過）與既有舊版存檔 fixture 遷移驗證（[`tests/fixtures/pre-polish-v1.json`](tests/fixtures/pre-polish-v1.json)），並以 `playwright-cli` 實測冷卻進度條與多視窗零跳動。
- [ ] P2 補齊後新增對應測試：17 種融合配方、融合魔彈首次固定與重複升級、融合魔彈 2 次反彈、穿甲魔彈穿房內障礙不穿房間邊界、14 種神級天賦解鎖與效果（含貪婪／慷慨）。

---

## P4｜中長期規劃缺口（需先定義規格再實作）

> 依 Issue #1 要求，以下項目須先於 `docs/規劃中/` 記錄數值、限制、條件、畫面與存檔格式討論，再決定是否實作。

- [ ] 建立 `docs/規劃中/` 目錄（目前不存在）。
- [ ] **100 層塔與光闇塔**：目前僅 5 房 10 場；需規劃 100 層進度、層數解鎖、光闇塔規則、獎勵與存檔結構。
- [ ] **三至五元素魔法**：目前僅雙成分基礎法術與 5 種素材；需規劃自由組合 3、4、5 元素的施法／合成系統與平衡。
- [ ] **新增地形圖（房型／場景）**：目前僅 4 種一般房＋守塔房；需規劃新房型主題、障礙配置、出生點與像素圖集。
- [ ] **新增敵人角色**：目前僅裂岩蟎、徘徊晶靈、幽影、石像守衛 4 種；需規劃新敵人數值、AI 行為、出現房型／層數與美術。
- [ ] **首領（Boss）角色生成**：目前無首領機制；需規劃生成條件／波次、多階段行為與攻擊、專屬血條／音效與掉落獎勵。
- [ ] **手機與其他輸入平台**（待裁決）：確認是否支援觸控虛擬搖桿、手把與行動端專屬介面。

---

## 附錄：已符合 Issue #1 的項目（無需重做）

- 四種一般房型洗牌（藏書室、星儀室、元素廳、核心祭壇室）＋守塔房隨機插入第 2–4 間。
- 每房 2 場、第 `n` 場生成 `4 + n` 名敵人、生命與傷害倍率 `1 + 0.12 × (n - 1)`、波間 1.5 秒。
- 守塔房機制（約 2/3 敵人優先打蛋、蛋累計 100 次命中、破蛋轉向玩家、存活得替身與等於生命上限的紫色護盾、護盾先吸傷、生命恢復品與療癒術同補生命與護盾、歸零耗替身回滿生命魔力）。
- WASD／方向鍵／點擊地面繞路移動、移動鍵中止路徑、面向標示；4 格快捷鍵、開局魔法彈於第 1 格、長按連發；改鍵與衝突檢查（保留 `Esc` 與方向鍵）。
- 前方 180 度未遮擋自動瞄準（最近正前方、同角度取最近、無目標直射）；攻擊共用冷卻、療癒術獨立計時；線段碰撞檢查與流場繞路。
- 初始屬性、魔力自然恢復、升級門檻與每級獎勵、6 項屬性每點加成、基礎擊殺／清波獎勵、素材上限 999、3 階生命／魔力恢復品、4 種基礎敵人數值、15% 基礎素材掉落率。
- `slime_save_v1` 舊金幣遷移、Web Locks 跨分頁寫入鎖、歷史返回重取鎖與狀態提示、未知版本不覆蓋。
- `480×270` 內部解析度、關閉平滑與像素插值、點擊座標換算、原生對話框、背景／面板暫停清輸入、單一 `rAF` 與固定 `1/60` 秒步進（每幀最多 5 步）。
- 桌面版音樂與音效（PR #2 已實作）。
