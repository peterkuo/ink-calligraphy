# ink-calligraphy 專案交接

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**

## 目標與使用情境

- 來源：9 人陪審團公投榜 Top 100 **#042｜毛筆書法與水墨字帖練習（Ink Calligraphy）**。
- 對標：Zen Brush / 墨趣書法 / Procreate（80/20 純淨核心：零廣告、免訂閱、開箱即寫）。
- 主要裝置：全裝置 RWD（行動裝置優先，支援觸控筆壓感與手指筆速模擬；桌機支援滑鼠繪圖與快捷鍵）。
- 地區分類：**(B) 文化／書法工具**，不標記硬地區 `data-region`。
- 分享歸類（R053）：**成果創作型** — 主工具列「匯出」面板內含「分享作品」（原生分享 PNG 檔＋摘要文字，降級下載＋複製摘要）；「？」說明頁頂端保留「分享這個工具」。

## 本輪已完成項目（v001 · Beta）

1. 自 `webapp-kit` 範本建立獨立資料夾 `C:\projects\webApp\ink-calligraphy` 與獨立 Git 儲存庫（`main` 分支）。
2. 原創 SVG 線條圖示介面與 `tools/icons.mjs` 繪製之反鋸齒宣紙圓相（Ensō）＋朱砂閒章圖示（180／192／512 px）。
3. 純前端 Canvas 2D 書法物理引擎（`brush.js`）：
   - 確定性種子生成宣紙纖維質感背景（快取於離線畫布）。
   - 米字格／九宮格／田字格／空白四種紙格，內建 10 個經典練習字（`永 水 心 靜 墨 和 春 福 龍 竹`），開箱預設顯示半透明「永」字描紅字帖。
   - 支援 1–4 個自訂文字、4 段描紅濃度與「永字八法」動畫示範筆墨。
   - 筆速模擬壓感＋硬體觸控筆壓感融合、暈染滲墨、多絲筆毫飛白枯筆效果、4 種墨色（焦墨／濃墨／淡墨／朱砂）與即時筆鋒預覽。
   - 向量正規化座標儲存筆跡，Undo/Redo 省記憶體（避開 iOS Safari 多張點陣圖爆記憶體問題），清空採 4.5 秒 Top-Layer Undo Toast（R098/R099）。
4. 匯出宣紙 PNG（1200×1200，可選格線與自訂朱砂落款章）、分享作品、JSON 備份與還原（含 schema 驗證防損毀）。
5. 完成 18 語系 UI（`locales.js`）與 `tools/directory-names.json` 18 語系公開目錄名稱，頁首依 R042 顯示不可點擊純文字 `v001 · Beta by TaiOne`（`version.js` 嚴格保持 `const RELEASE = 'v001';`）。
6. 「？」說明頁頂端收納語系下拉選單（R100）與分享工具鈕，內含 R034 粗體重點分段說明、離線 HTML 下載、歷史版本（首版 `[]`）、R042 公開清單連結、意見與許願箱連結與 MIT 授權聲明。
7. GoatCounter 統計固定指向 `https://taione.goatcounter.com/count`，僅於 `https://peterkuo.github.io/ink-calligraphy/` 及其 `index.html` 上線可見時送出一次。

## 預覽編號與 Git / GH 狀態

- 版號：`v001`（頁首顯示 `v001 · Beta`）。
- 遠端 GitHub 儲存庫：尚未建立（**嚴守新 App 首發 GH 單線解耦規範，未執行 `gh repo create` 或推送**）。
- 預期正式網址：`https://peterkuo.github.io/ink-calligraphy/`（分支 `main` 根目錄，公開 GitHub Pages）。
- 公開目錄 `webApps`：尚未投遞（待 GH 發布員建倉、啟用 Pages、線上驗收後統一投遞 `directory-queue`）。
- Local 測試清單：已登記並刷新（見本機收尾報告）。

## 檔案分工與快取

- `index.html` / `style.css` / `brush.js` / `app.js` / `locales.js` / `site.js` / `download.js` / `versions.js` / `sw.js` / `version.js` / `manifest.webmanifest`
- `offline.html`：由 `node tools/prepare-preview.mjs` 產生，內嵌 CSS／JS／MIT LICENSE，保留 R042 公開清單與許願箱白名單連結，不含 SW／GoatCounter／外部 CDN。
- `history/index.json`：首版為 `[]`。
- `localStorage` 鍵：`ink-calligraphy.language`、`ink-calligraphy.state.v1`（含 `schemaVersion: 1`，所有讀寫與 `JSON.parse` 皆包 `try/catch`）。

## 測試與驗收紀錄

- `node --test tools/verify.mjs`：**PASS（19/19 passed, 0 failed, 0 skipped）** — 涵蓋 18 語系 UI 與 `directory-names.json`、單檔 `offline.html` 一致性與白名單、SW 雙模式快取隔離、GoatCounter 隱私隔離、歷史版本封存防呆、`preview.mjs` 放行清單與零孤兒互動控件。
- `webapp-kit/tools/stability-lint.mjs ink-calligraphy --strict`：**PASS（0 error, 0 warn）**。
- `webapp-kit/tools/stability-smoke.mjs ink-calligraphy`：**PASS（5/5 gates）**。
- 暫存無頭瀏覽器（CDP）深度功能＋RWD 驗證（已完成並清除暫存腳本）：
  - `node --check` 全數 `.js` 零語法錯、零重複 `id`、零寫死根路徑。
  - 桌面 `1280×800` 與手機 `390×844`：零水平溢位、0 `console.error`／`pageerror`／HTTP ≥400、全可見互動控件通過中心點 Hit-Test 與觸控尺寸檢核。
  - 核心流程通過：頁首顯示 `v001 · Beta by TaiOne`、「永字八法」示範筆墨、滑鼠／觸控即時筆跡、Undo/Redo、清空 4.5s Top-Layer Undo Toast、`localStorage` 重載還原、`1200×1200` 宣紙 PNG（含朱砂印）匯出、`de`／`ar`（RTL）無爆版、`file://offline.html` 獨立啟動。
  - 視覺人工複核：已修正 `.meta-line` flex 吞空格問題（`v001 · Beta by TaiOne`）、加密筆刷內插步長、微調「永」示範筆順對齊，並將圖示印章改為傳統篆印線條。
- **待實機驗證項目**：iPhone/iPad Safari（Apple Pencil 壓感、加入主畫面、斷網重開與單檔下載）、Android Chrome 安裝與觸控延遲手感、正式站 Pages 與 GoatCounter 入帳。

## 下一步（交由 GH 發布員單線執行）

1. 建立公開儲存庫 `peterkuo/ink-calligraphy`（About 簡述、Website 指向 `https://peterkuo.github.io/ink-calligraphy/`）。
2. 推送本機乾淨 `main` 分支，啟用 GitHub Pages（`main` / root）。
3. 確認正式站 `index.html`、`version.js`（`v001`）、`offline.html`、`history/index.json` 可用後，投遞 `directory-queue`（`webApps` 同步 `tools/directory-names.json` 18 語系並標記 `Beta`）。
4. 未來轉正（移除 `Beta`）前，須先通過 5 角色黑盒假人驗貨（Persona QA）。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T12:28:16.686Z
- **GitHub 儲存庫**：https://github.com/peterkuo/ink-calligraphy（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/ink-calligraphy/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs ink-calligraphy --sync --queue` 投遞至 `webApps` 待合批收錄。

- 2026-12-27 (v002): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。

## 2026-12-28 · v003 跨頁儲存增量

- INK-CALLIGRAPHY-P0-001 在 Web Locks 內比對向量筆跡 ID。復原、重做及清空只回放本頁修改，另一頁新增的筆跡須重開後查看。無鎖、跨頁超過 220 筆或配額不足時保留本頁並提示匯出 JSON。部署前的舊分頁仍使用舊版寫法。
- Chrome 桌機、手機直橫向與單檔驗證原例、反序、同時寫、復原、匯入與新 ID。兩端空白及預填各 10 輪，含清除、延遲事件和第三頁。19 項自動測試、全站 8 道及專案煙霧通過，靜態 0 錯誤 2 警告。
- [測試範圍](../tools/test-profile.json) 另列待實機，依 R227 r3 限本題獨立增量複驗。另需中心核對必要證據，未發布。
