import { defineConfig } from 'vite';

// Raiz = pasta renderer/. A página de preview fica em dev/index.html.
export default defineConfig({
  server: { port: 5173, strictPort: false },
  test: {
    include: ['test/unit/**/*.test.ts'],
    environment: 'node',
  },
} as any);
