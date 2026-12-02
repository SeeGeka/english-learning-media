import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 8080,
    open: false,
    host: true,
    watch: {
      ignored: ['**/.agents/**', '**/.git/**', '**/node_modules/**']
    }
  }
});
