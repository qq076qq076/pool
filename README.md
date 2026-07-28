# Pool 3D 網頁遊戲企劃與開發文件

## 線上 Demo

[開啟 GitHub Pages Demo](https://qq076qq076.github.io/pool/)

這個專案旨在開發一款以 3D 視角呈現、平面物理運動的撞球遊戲，重點放在直覺的操作、可玩性與後續擴充能力。

## 文件索引
- [遊戲設計文件](docs/game-design.md)
- [開發計畫文件](docs/development-plan.md)
- [MVP 工作拆分與驗收矩陣](docs/mvp-work-breakdown.md)
- [角色工作紀錄與交接](docs/work-log.md)
- [發布檢查表與部署指南](docs/release-guide.md)

## 專案目標
- 實現一個可玩、可展示的 2.5D 撞球體驗
- 先以單人對戰 AI 與雙人本地對戰為核心
- 以可擴充架構支援後續的道具、關卡與網路模式

## 本機執行

```bash
npm install
npm run dev
```

驗證 production build 與規則測試：

```bash
npm test
npm run build
```
