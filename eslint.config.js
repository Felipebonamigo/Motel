import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', 'docs/**'],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      // parametro exigido pela assinatura, mas ainda sem uso: prefixo `_`
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // A API so toca o banco dentro de comTenant: o cliente postgres mora so em apps/api/src/banco.ts.
    files: ['apps/**/*.{ts,tsx,js,mjs}'],
    ignores: ['apps/api/src/banco.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'postgres',
              message: 'Use comTenant de apps/api/src/banco.ts; o cliente postgres nao e importado fora dele.',
            },
          ],
        },
      ],
    },
  },
)
