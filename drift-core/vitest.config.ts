import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts', 'src/**/__tests__/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'src/**/*.spec.ts',
        'src/**/__tests__/**',
        'dist/',
      ],
    },
  },
  resolve: {
    alias: {
      '@quarry-systems/drift-contracts': path.resolve(__dirname, '../drift-contracts/src'),
      '@quarry-systems/drift-core': path.resolve(__dirname, './src'),
    },
  },
});
