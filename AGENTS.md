# ink-calligraphy 專案規則

此為獨立的 GitHub Pages 靜態 Web App（Top 100 #042，毛筆書法與水墨字帖練習）。先讀共用工作區 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案具體例外優先。溝通與交接使用繁體中文（台灣）。

- 開工順序：`README.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md` → `docs/RIGHTS.md` 與 Git 工作區。嚴格隔離，不主動讀寫其他專案。
- 開發與預覽流程：交付內容異動後執行 `node tools/prepare-preview.mjs` 準備版號與 `offline.html`，再跑 `node --test tools/verify.mjs` 與共用庫 `stability-lint.mjs`、`stability-smoke.mjs`。
- 本專案為純前端靜態工具（100% 離線、零後端、零廣告、零外部 CDN）。所有筆跡、偏好與 JSON 備份僅保存於本機 `localStorage` 與使用者自行匯出的檔案。
- **Beta 標記**：`version.js` 嚴格保持 `const RELEASE = 'v001';`（純三位數格式，不混入文字），頁首顯示低調的 `v001 · Beta by TaiOne` 純文字。轉正移除 `Beta` 前須先通過 5 角色黑盒假人驗貨（Persona QA）。
- **地區分類**：本 App 屬 **(B) 文化／書法工具**（全球通用），公開清單不加硬地區 `data-region` 標記，正式版支援全 18 語系 UI 與 18 語系公開目錄名稱。
- **分享歸類（R053）**：本工具屬成果創作型，分享作品入口置於主工具列「匯出」面板，並於「？」說明頁頂端保留「分享這個工具」按鈕。
- **發布模式**：本輪依「新 App 首發 GH 單線解耦」規範，只完成實作、驗收、本機 `git commit`、登記 Local 清單與釋放鎖；建倉與 GitHub Pages 發布統一交由常駐窗口「GH 發布員」單線執行。

## 本專案特有指令

```sh
node tools/icons.mjs            # 重新產生原創圓相毛筆與朱砂印圖示（僅在調整圖示時執行）
node tools/prepare-preview.mjs  # 準備版號與 offline.html
node --test tools/verify.mjs    # 執行單元與規範驗證
node tools/preview.mjs          # 本機預覽（預設 http://127.0.0.1:4173/）
```
