import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unidade',
          include: ['packages/*/test/**/*.test.ts', 'apps/*/test/unidade/**/*.test.{ts,tsx}'],
        },
      },
      {
        test: {
          name: 'integracao',
          include: ['apps/api/test/integracao/**/*.test.ts', 'testes/banco/**/*.test.ts'],
          fileParallelism: false,
          testTimeout: 20000,
        },
      },
    ],
  },
})
