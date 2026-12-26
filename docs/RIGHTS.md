# ink-calligraphy 素材與授權

起始程式、共用工具與通用翻譯骨架來自本機 `webapp-kit`（MIT 授權），保留原著作權與授權聲明。所有介面圖示、毛筆渲染引擎（`brush.js`）、宣紙纖維紋理、朱砂落款印、示範「永字八法」筆跡與應用程式圖示（`tools/icons.mjs`）均為本專案原創自行繪製，使用系統字型，零外部圖片、零外部字體、零第三方套件。TaiOne 僅作個人筆名，商標沿用既有查核紀錄。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| `webapp-kit` 範本與共用工具 | TaiOne · MIT License | 保留版權與 MIT 聲明即可修改及再散布 | `LICENSE`、`offline.html`（2026-12-26） |
| 毛筆引擎、宣紙紋理、圖示與 UI SVG | TaiOne · 原創自製 · MIT License | 保留版權與 MIT 聲明 | `brush.js`、`tools/icons.mjs`（2026-12-26） |
| 18 語系文字與 `directory-names.json` | TaiOne · 原創撰寫 · MIT License | 保留版權與 MIT 聲明 | `locales.js`、`tools/directory-names.json`（2026-12-26） |

## 歷史版本

首版 `v001` 尚未發布，故 `history/index.json` 為空陣列 `[]`。後續正式發布由 `tools/publish.mjs` 呼叫 `tools/history.mjs` 封存乾淨單檔並保留完整 MIT 授權與儲存隔離。

## 瀏覽統計（2026-12-26）

正式站預計啟用 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線瀏覽。未散布第三方統計程式。限定正式站 `/ink-calligraphy/` 與 `index.html`，排除網址參數、筆跡操作與離線使用。見[隱私說明](https://www.goatcounter.com/help/privacy)與[使用條款](https://www.goatcounter.com/help/terms)。下載離線版不啟用統計。
