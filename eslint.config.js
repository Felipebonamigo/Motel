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
    // A chave de servico do Supabase so e lida em apps/api/src/auth-admin.ts (04-comandos-e-api.md §6).
    files: ['apps/**/*.{ts,tsx,js,mjs}'],
    ignores: ['apps/api/src/auth-admin.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          // desestruturacao: const { SUPABASE_SERVICE_ROLE_KEY } = process.env
          selector: "ObjectPattern > Property[key.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "ObjectPattern > Property[key.value='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "MemberExpression[property.value='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
      ],
    },
  },
  {
    // A tela nao escreve no banco (so enviarComando) e nao le o relogio do aparelho (so dados/relogio.ts e
    // sessao/dispositivo.ts). O flat config SUBSTITUI no-restricted-syntax por bloco: os seletores da chave de
    // servico sao repetidos aqui para a protecao nao sumir em apps/web/src.
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/dados/relogio.ts', 'apps/web/src/sessao/dispositivo.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          // desestruturacao: const { SUPABASE_SERVICE_ROLE_KEY } = process.env
          selector: "ObjectPattern > Property[key.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "ObjectPattern > Property[key.value='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "MemberExpression[property.value='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "CallExpression[callee.property.name='insert']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='update']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='delete']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='upsert']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='rpc']",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Use useAgora()/agoraSincronizado(); a tela nao le o relogio do aparelho.',
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Use useAgora()/agoraSincronizado(); new Date() sem argumento le o relogio do aparelho.',
        },
      ],
    },
  },
  {
    // Mesma regra de escrita e chave de servico nas duas excecoes de relogio (la `new Date()` e permitido).
    files: ['apps/web/src/dados/relogio.ts', 'apps/web/src/sessao/dispositivo.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          // desestruturacao: const { SUPABASE_SERVICE_ROLE_KEY } = process.env
          selector: "ObjectPattern > Property[key.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "ObjectPattern > Property[key.value='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "MemberExpression[property.value='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'A chave de servico so e lida em apps/api/src/auth-admin.ts.',
        },
        {
          selector: "CallExpression[callee.property.name='insert']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='update']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='delete']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='upsert']:has(CallExpression[callee.property.name='from'])",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
        },
        {
          selector: "CallExpression[callee.property.name='rpc']",
          message: 'A tela nao escreve no banco: use useComando/enviarComando.',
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
