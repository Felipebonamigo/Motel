import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { expect, test } from 'vitest'
import { ambiente } from '../apoio/fabrica.js'

// A chave anonima e publica: com cadastro aberto, qualquer um ocuparia o e-mail sintetico de um
// funcionario antes de o dono cria-lo. Usuarios so nascem pela chave de servico (membro.criar, criar-motel).
test('cadastro pela chave anonima e recusado', async () => {
  const anonimo = createClient(ambiente.url, ambiente.anonKey, { auth: { persistSession: false } })
  const { data, error } = await anonimo.auth.signUp({
    email: `intruso-${randomUUID().slice(0, 8)}@exemplo.test`,
    password: 'senha-de-teste-123',
  })
  expect(data.user).toBeNull()
  expect(error?.code).toBe('signup_disabled')
})
