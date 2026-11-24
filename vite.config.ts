import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths: the build works both at the domain root and under /<repo>/ on GitHub Pages.
  base: './',
});
