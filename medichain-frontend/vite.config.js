import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path  from 'path';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  build: {
    outDir:    'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor':  ['react', 'react-dom', 'react-router-dom'],
          'motion-vendor': ['framer-motion'],
          'three-vendor':  ['three', '@react-three/fiber', '@react-three/drei'],
          'ui-vendor':     ['lucide-react', 'clsx', 'react-hot-toast'],
          'data-vendor':   ['axios', 'zustand', 'date-fns'],
        },
      },
    },
  },
  envPrefix: 'VITE_',
}));
