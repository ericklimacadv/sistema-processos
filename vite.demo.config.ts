import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig({plugins:[react(),tailwind()],base:'./',build:{outDir:'dist-demo',assetsInlineLimit:1000000,rollupOptions:{output:{inlineDynamicImports:true}}}});
