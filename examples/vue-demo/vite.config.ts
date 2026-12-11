import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    // The wrapper is linked from packages/vue, which has its own dev copy of Vue; use this app's copy only
    dedupe: ['vue'],
  },
  build: {
    // The editor bundle (~890 kB) is loaded lazily by the wrapper; it is one self-contained chunk by design
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5174,
    // The core package and wrapper are linked from outside this folder (file: dependencies)
    fs: { allow: ['../..'] },
  },
});
