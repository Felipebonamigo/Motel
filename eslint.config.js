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
  {
    // O motor de tarifas e puro (03-motor-de-tarifas.md §1): "agora" e sempre parametro.
    files: ['packages/motor-tarifas/src/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Motor puro: receba o instante por parametro.',
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Motor puro: new Date() sem argumento le o relogio.',
        },
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: 'Motor puro: sem aleatoriedade.',
        },
      ],
      'no-restricted-globals': ['error', 'fetch', 'process', 'window'],
    },
  },
)
