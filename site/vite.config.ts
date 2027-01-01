import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: { port: 5208, strictPort: true, host: true },
  // ygg-ui is a linked folder with its own node_modules; keep one copy of React.
  resolve: { dedupe: ['react', 'react-dom'] },
});
