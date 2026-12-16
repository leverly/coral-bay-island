import { defineConfig } from 'vite';

// GitHub Pages 项目站点部署在 /<repo>/ 下：用相对 base，并把构建产物输出到 docs/ 作为 Pages 发布目录
export default defineConfig({
  base: './',
  build: {
    outDir: 'docs',
    assetsDir: 'assets',
    emptyOutDir: true,
  },
});
