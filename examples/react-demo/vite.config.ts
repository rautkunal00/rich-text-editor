import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The wrapper is linked from packages/react, which has its own dev copy of React; use this app's copy only
    dedupe: ['react', 'react-dom'],
  },
  build: {
    // The editor bundle (~890 kB) is loaded lazily by the wrapper; it is one self-contained chunk by design
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5173,
    // The core package and wrapper are linked from outside this folder (file: dependencies)
    fs: { allow: ['../..'] },
  },
});
