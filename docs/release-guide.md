# 發布檢查表與部署指南

## 目前版本

- 版本：3D Prototype 0.3
- 發布類型：靜態網站；不需要後端服務或帳號系統。
- 已驗證：規則測試 8/8、production build、Chrome 桌面與 390×844 響應式版面。

## 發布前檢查表

- [x] `npm test` 通過。
- [x] `npm run build` 通過。
- [x] Chrome 無 console error。
- [x] 主選單、教學、開始、暫停、設定、球在手與重開流程已驗證。
- [x] 1280×720 與 390×844 版面未裁切。
- [ ] Safari 與 Edge 實機回歸。
- [ ] 平板／手機觸控實機回歸。
- [ ] 真實裝置效能量測與可用性測試。
- [ ] 指定部署平台、網域與錯誤追蹤服務。

任何阻斷或嚴重缺陷（無法開始／完成對局、勝負誤判、介面卡死）都必須修正並回歸測試後才能公開發布。

## 建置產物

執行 `npm run build` 後，所有可部署檔案位於 `dist/`。此目錄是唯一需要上傳至靜態託管服務的內容。

## 部署選項

### Netlify

1. 將專案推送至 GitHub、GitLab 或 Bitbucket。
2. 在 Netlify 建立「Add new site」並選取 repository。
3. Build command 填入 `npm run build`；Publish directory 填入 `dist`。
4. 設定 Node.js 20 以上，完成部署後開啟 Preview URL 驗收。

### Vercel

1. 匯入 Git repository。
2. Framework Preset 選 `Vite`。
3. Build Command 為 `npm run build`；Output Directory 為 `dist`。
4. 先部署 Preview，依本文件的檢查表驗收後再推至 Production。

### GitHub Pages

1. 在 CI 執行 `npm ci && npm run build`。
2. 將 `dist/` 發布至 GitHub Pages artifact。
3. 若網站不是掛在自訂網域根目錄，需在 Vite 設定正確的 `base` 路徑後再建置。

## 已知限制與下版建議

- 觸控目前採單一拖曳；正式手機版應改為雙階段瞄準／擊球按鈕。
- 音效與輔助線設定尚未以 localStorage 保存。
- 分數顯示為入袋總數，尚未顯示實球／條紋球剩餘數量。
- 本版是本地雙人；AI、旋轉、線上同步與帳號系統尚未實作。
- Rapier WASM 目前使初始 JavaScript bundle 約 2.7 MB；公開發布前應以動態載入或分包降低首次載入成本。
