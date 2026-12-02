import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';

export default defineConfig({
  plugins: [react(), svgr()],
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-dom/client', 'motion/react', 'motion/react-m', 'clsx', 'prop-types'],
  },
  build: {
    rolldownOptions: { input: { game: 'index.html', garage: 'garage.html' } },
  },
});
