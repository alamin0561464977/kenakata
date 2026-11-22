import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/recharts/')) return 'charts';
          if (id.includes('/node_modules/framer-motion/')) return 'motion';
          if (id.includes('/node_modules/lucide-react/')) return 'icons';
          if (/\/node_modules\/(react|react-dom|scheduler|zustand)\//.test(id)) return 'framework';
        },
      },
    },
  },
  server: { proxy: { '/api': 'http://localhost:4000' } },
});
