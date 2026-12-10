/** Erros que nascem no navegador (sem rede, resposta que nao e JSON): nunca vem da API, nao entram em CODIGOS_ERRO. */
export const CODIGOS_CLIENTE = ['SEM_CONEXAO', 'FALHA_DE_REDE'] as const

/** Codigo de erro (API ou cliente) para texto de tela. Codigo sem mapa mostra o proprio codigo. */
const MENSAGENS: Record<string, string> = {
  // cliente
  SEM_CONEXAO: 'Sem conexão. Aguarde a conexão voltar para continuar.',
  FALHA_DE_REDE: 'Sem conexão com o servidor. Verifique a internet.',
  // transporte e pipeline
  ENTRADA_INVALIDA: 'Dados inválidos. Confira os campos.',
  NAO_AUTENTICADO: 'Sua sessão expirou. Entre de novo.',
  SEM_PERMISSAO: 'Você não tem permissão para isso.',
  APROVACAO_NECESSARIA: 'Esta ação precisa da aprovação de um gerente.',
  PIN_INVALIDO: 'PIN incorreto.',
  PIN_BLOQUEADO: 'PIN bloqueado por excesso de tentativas. Aguarde alguns minutos.',
  ID_REUTILIZADO: 'Este lançamento já pode ter sido registrado. Confira antes de lançar de novo.',
  MUITAS_TENTATIVAS: 'Muitas tentativas com erro. Aguarde alguns minutos.',
  ERRO_INTERNO: 'Erro no servidor. Tente de novo em instantes.',
  // regras gerais e por comando
  NAO_ENCONTRADO: 'Não encontramos o item. Atualize a tela e tente de novo.',
  MOTIVO_INVALIDO: 'Escolha um motivo válido.',
  NOME_DUPLICADO: 'Já existe um item com esse nome.',
  SUITE_OCUPADA: 'A suíte está ocupada.',
  LOGIN_DUPLICADO: 'Já existe um usuário com esse login.',
  ULTIMO_DONO: 'O motel precisa ter pelo menos um dono ativo.',
  TABELA_NAO_EDITAVEL: 'Esta tabela de preços não pode mais ser editada.',
  CONSUMO_JA_ESTORNADO: 'Este consumo já foi estornado.',
  ESTADIA_NAO_ABERTA: 'A estadia não está aberta.',
  TABELA_INVALIDA: 'A tabela de preços tem erros. Corrija antes de publicar.',
  TURNO_JA_ABERTO: 'Já existe um turno aberto.',
  SEM_TURNO_ABERTO: 'Abra um turno antes de continuar.',
  SALDO_INSUFICIENTE: 'Saldo do caixa insuficiente para esta saída.',
  SUITE_INDISPONIVEL: 'A suíte não está disponível.',
  SEM_TABELA_PUBLICADA: 'Não há tabela de preços publicada.',
  MAIORIDADE_NAO_CONFERIDA: 'Confirme a maioridade dos hóspedes para continuar.',
  MODO_COBRANCA_INVALIDO: 'Modo de cobrança inválido para esta ação.',
  PRODUTO_INATIVO: 'Este produto está desativado.',
  CONTA_JA_SOLICITADA: 'A conta desta estadia já foi pedida.',
  CONTA_NAO_SOLICITADA: 'Peça a conta antes de receber.',
  DESCONTO_EXCESSIVO: 'O desconto passa do limite permitido.',
  TROCA_EXIGE_MANTER_TARIFA: 'Esta troca de suíte exige manter a tarifa.',
  HORARIO_INVALIDO: 'Horário inválido.',
  TOTAL_DIVERGENTE: 'O valor da conta mudou. Confira o novo valor.',
  PAGAMENTO_DIVERGENTE: 'Os pagamentos não fecham com o total da conta.',
  CANCELAMENTO_COM_CONSUMO: 'Não dá para cancelar uma estadia com consumo lançado.',
  SUITE_NAO_SUJA: 'A suíte não está suja.',
  // motor de tarifas
  INTERVALO_INVALIDO: 'Período inválido.',
  CATEGORIA_DESCONHECIDA: 'Categoria de suíte desconhecida na tabela de preços.',
  LINHA_INDISPONIVEL: 'Esta tarifa não está disponível neste horário.',
  SEM_TARIFA: 'Não há tarifa para este período.',
  TARIFA_AMBIGUA: 'Há mais de uma tarifa possível. Revise a tabela de preços.',
  CONVERSAO_CICLICA: 'A tabela de preços tem conversão em ciclo. Revise a tabela.',
}

export function mensagemDeErro(codigo: string): string {
  return MENSAGENS[codigo] ?? `Não foi possível concluir (${codigo})`
}
