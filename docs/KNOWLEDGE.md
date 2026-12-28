# ink-calligraphy 專案知識庫

> 最後壓縮日期：2026-12-26（v001 · Beta 建置）
> 本檔為 `ink-calligraphy` 專案專屬知識（純標準 Markdown、隨專案 Git 保存；壓縮後建議 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 以 80/20 純淨核心對標 Zen Brush / 墨趣書法 / Procreate：零廣告、零訂閱、3 秒即開，模擬筆速壓感、暈染與飛白枯筆，內建米字格／九宮格／田字格與半透明描紅字帖，匯出宣紙作品。

### 🏛️ 不可動憲法原則
- 100% 純前端靜態網頁（零後端、免登入、零廣告、零外部 CDN）。
- 開箱即有預設「永」字米字格描紅範例可立刻互動書寫。
- 嚴防 iOS Safari 記憶體上限（無 40MB+ AI 模型、畫布尺寸上限 2048px、以向量筆跡取代點陣快照存歷史）。
- 首發採 GH 單線解耦：開發端完成本機驗收與提交即釋鎖收尾，由 GH 發布員統一建倉與發布。

### 🗣️ 真人關鍵原話摘錄
- `2026-12-26`：「模擬筆速壓感與飛白暈染，內建米字格/九宮格與半透明描紅字帖，匯出宣紙作品」

## 💡 第二層：給人看的技術真相與決策依據

- `2026-12-26`｜向量筆跡 vs 點陣圖 Undo｜以正規化座標 `[0..1]` 儲存每筆 `{x,y,t,p,hw}` 並搭配單張離線 `savedLayer` 畫布，記憶體不到 1MB 且可無損縮放與 1200×1200 匯出；代價是超大量複雜筆畫重繪需數毫秒（以 `MAX_STROKES = 220` 與 `MAX_POINTS_PER_STROKE = 900` 保護流暢度）。
- `2026-12-26`｜無外部字體｜描紅字帖使用系統楷體／宋體字型堆疊（`Kaiti TC / DFKai-SB / Songti TC / Hiragino Mincho`），維持零 CDN 與離線單檔體積小巧；不同作業系統顯示的描紅字形筆風略有差異。
- `2026-12-26`｜`version.js` 純格式要求｜`sw.js`、`verify.mjs` 與 `prepare-preview.mjs` 嚴格檢查 `const RELEASE = 'v001';`，因此 `· Beta` 僅顯示於頁首 UI 文字，絕不寫入 `version.js`。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策
- `2026-12-26`｜頁首極簡（R100）｜語系下拉選單收進「？」頂端，手機底部工具列嚴守 2 排、每鍵 ≥ 44px、僅「匯出」採朱砂主強調色。
- `2026-12-26`｜清空防誤觸（R099）｜點擊清空不跳阻塞 `confirm()`，改立即清空並顯示 4.5 秒 Top-Layer `popover="manual"` 可點擊 Undo Toast。
- `2026-12-26`｜18 語系一次齊全｜雖為 Beta 試作版，仍補齊 18 語系 UI 與 `tools/directory-names.json` 以通過 `template/tools/verify.mjs` 嚴格檢查。

### 踩坑與解法
- `2026-12-26`｜`offline.html` 外鏈白名單｜範本 `verify.mjs` 原只放行 `#feedback`；新增 R042 `#moreApps` 公開清單連結後須同步精確加入該 URL 白名單，其餘外鏈仍維持禁止。

### 🚫 故意不做／已否決方案
- 不在主畫面放置花哨教學彈窗、廣告或登入牆。
- 不在 `localStorage` 存 base64 點陣圖快照，避免 Safari 配額滿與閃退。

## 📥 第四層：近期討論收件區（待壓縮）

（目前無）
## 領域與參考關係

向量筆跡用獨立 ID 比對，不因切到背景就寫回整張紙。既有無 ID 的筆跡按原索引辨認。復原、清空僅移除本頁所見筆跡，跨頁合計超過 220 筆時留在本頁並提示匯出 JSON。

```knowledge-links
{
  "app":"ink-calligraphy",
  "domain":"影像／畫布",
  "secondary":["向量筆跡與本機儲存"],
  "families":["KNOWLEDGE-IMAGE-CANVAS"],
  "links":[{"source":"free-board","version":"v003","type":"reference","align":"沿用鎖內逐項合併與同父修訂偵測，另驗筆跡 ID、清空復原及兩側像素","triggers":["storage","R204"],"differences":[]}]
}
```
