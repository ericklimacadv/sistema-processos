import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import {fileURLToPath} from 'node:url';
export default defineConfig(({mode})=>({
 plugins:[react(),tailwind()],
 resolve:{alias:[{find:/^\.\/demo$/,replacement:fileURLToPath(new URL('./src/demo.disabled.ts',import.meta.url))}]},
 build:{outDir:mode==='pilot'?'dist-pilot/client':'dist-release/client',emptyOutDir:true,sourcemap:false}
}));
