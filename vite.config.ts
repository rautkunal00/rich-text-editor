import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    emptyOutDir: false,

    cssCodeSplit: false,

    lib: {
      entry: path.resolve(__dirname, 'src/index.ts'),
      name: 'RichTextEditor',

      formats: ['es', 'umd'],

      fileName: (format) => {
        if (format === 'es') {
          return 'rich-text-editor.es.min.js';
        }

        return 'rich-text-editor.umd.min.cjs';
      },
    },

    rollupOptions: {
      external: [],
      output: {
        globals: {}
      }
    }
  }
});