# 史萊姆：極致魔法

繁體中文的俯視像素地牢遊戲。穿越五間房、迎戰十場並用採集的元素素材合成法術。守塔房中的蛋若撐過兩波，可獲得一次替身。

## 啟動

在專案目錄啟動靜態伺服器，再開啟 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

以靜態 HTTPS 站點部署時，將 `index.html`、`src/` 和 `assets/` 一起上傳。遊戲使用 ES modules，請從 HTTP 本機測試或 HTTPS 開啟。Web Locks 用於跨分頁保存，存檔由目前瀏覽器的 `localStorage` 管理。

## 操作

| 按鍵 | 動作 |
|---|---|
| WASD、方向鍵或點擊地面 | 移動與調整面向 |
| 1–4 | 施放快捷欄法術，開局的魔法彈在第 1 格 |
| Esc | 暫停或關閉暫停面板 |
| I | 配裝 |
| C | 合成 |
| M | 查看自動存檔 |

暫停時可配點、買恢復品或被動、出售元素素材及改鍵。清完兩波後，右側箭頭門「前往下一房」通往主線，左下葉芽門「採集素材」可進入一次性採集區。從「返回地牢」回到原房。續玩讀取進行中的自動存檔。

首房操作提示會顯示目前綁定的按鍵，成功移動或施法後各自收起。主選單和暫停面板的「聲音與提示」可調整音樂、音效、全部靜音或重新學習操作。設定存於獨立的 `saramu_preferences`。原有的 `saramu_save` 可直接續玩。

第一次操作會開啟聲音。探索與戰鬥各有一首原創循環曲，暫停或切到背景會停止播放。兩首曲子隨 `assets/` 部署，可用 `python3 tools/score.py` 重新產生。戰鬥事件同時驅動像素特效與合成音效，戰場會讀取系統的減少動態效果設定。

## 驗證

使用 Node.js 22 或更新版本執行測試。

```sh
npm ci
npm test
npx playwright install chromium firefox webkit
npm run test:browser
CAPTURE_SCREENSHOTS=1 npm run test:browser
```

瀏覽器測試自行啟動本機靜態伺服器。截圖選項涵蓋 1280×720、1920×1080、2 倍像素密度與窄視窗，檔案存到 `test-results/`。單元測試涵蓋 60 Hz／120 Hz 固定步進、兩種守塔結果、跨局資料及其他核心規則。

完整玩法見 [GAME_SPEC.md](GAME_SPEC.md)，法術與被動見 [SKILLS.md](SKILLS.md)。本機像素圖片由 `tools/draw-art.py` 繪製，可在安裝 Pillow 後用 Python 重新產生。

改版前後的藏書室截圖、第十波幀時間與首玩驗收進度見[桌面試玩版驗收紀錄](docs/desktop-demo/README.md)。
