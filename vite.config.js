import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages 專案頁面會掛在 /pool/，開發伺服器不受此設定影響。
  base: process.env.GITHUB_ACTIONS ? '/pool/' : '/',
});
