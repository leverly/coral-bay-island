import { defineConfig } from 'vite';

// GitHub Pages 项目站点部署在 /<repo>/ 下，使用相对 base 让资源路径随页面位置解析
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
});
