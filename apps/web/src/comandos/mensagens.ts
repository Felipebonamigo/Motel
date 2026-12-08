/** Codigo de erro (API ou cliente) para texto de tela. Codigo sem mapa mostra o proprio codigo. */
const MENSAGENS: Record<string, string> = {
  ENTRADA_INVALIDA: 'Dados inválidos. Confira os campos.',
  NAO_AUTENTICADO: 'Sua sessão expirou. Entre de novo.',
  SEM_PERMISSAO: 'Você não tem permissão para isso.',
  APROVACAO_NECESSARIA: 'Esta ação precisa da aprovação de um gerente.',
  PIN_INVALIDO: 'PIN incorreto.',
  PIN_BLOQUEADO: 'PIN bloqueado por excesso de tentativas. Aguarde alguns minutos.',
  ID_REUTILIZADO: 'Este envio já foi usado. Tente de novo.',
  FALHA_DE_REDE: 'Sem conexão com o servidor. Verifique a internet.',
  MUITAS_TENTATIVAS: 'Muitas tentativas com erro. Aguarde alguns minutos.',
  ERRO_INTERNO: 'Erro no servidor. Tente de novo em instantes.',
}

export function mensagemDeErro(codigo: string): string {
  return MENSAGENS[codigo] ?? `Não foi possível concluir (${codigo})`
}
