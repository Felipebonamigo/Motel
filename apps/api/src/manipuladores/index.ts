import type { TipoComando } from '@gestor/contratos'
import type { Manipulador } from './contexto.js'
import { salvarCategoria, salvarMotivo, salvarProduto, salvarSuite } from './cadastro.js'
import { alterarMembro, criarMembro, definirPin } from './membro.js'
import { abrirEstadia } from './estadia-abrir.js'
import { ajustar, corrigirEntrada, prorrogar, solicitarConta } from './estadia-conta.js'
import { cancelarEstadia, trocarSuite } from './estadia-cancelar-trocar.js'
import { encerrarEstadia } from './estadia-encerrar.js'
import { alterarPessoas, estornarConsumo, lancarConsumo } from './estadia-consumo.js'
import { bloquearSuite, concluirLimpeza, iniciarLimpeza, liberarSuite } from './suite.js'
import { configurarMotel } from './motel.js'
import { publicarTabela, salvarRascunho } from './tabela.js'
import { abrirTurno, fecharTurno, movimentarCaixa } from './turno.js'

export type { Contexto, Manipulador } from './contexto.js'

// Partial ate a Fase 1B (Task 17): tipo sem manipulador vira 400 no pipeline.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada manipulador recebe os dados ja validados pelo schema do tipo
export const manipuladores: Partial<Record<TipoComando, Manipulador<any>>> = {
  'motel.configurar': configurarMotel,
  'categoria.salvar': salvarCategoria,
  'suite.salvar': salvarSuite,
  'produto.salvar': salvarProduto,
  'motivo.salvar': salvarMotivo,
  'membro.criar': criarMembro,
  'membro.alterar': alterarMembro,
  'membro.definir_pin': definirPin,
  'tabela.salvar_rascunho': salvarRascunho,
  'tabela.publicar': publicarTabela,
  'turno.abrir': abrirTurno,
  'turno.fechar': fecharTurno,
  'caixa.movimentar': movimentarCaixa,
  'estadia.abrir': abrirEstadia,
  'estadia.lancar_consumo': lancarConsumo,
  'estadia.estornar_consumo': estornarConsumo,
  'estadia.alterar_pessoas': alterarPessoas,
  'estadia.solicitar_conta': solicitarConta,
  'estadia.prorrogar': prorrogar,
  'estadia.ajustar': ajustar,
  'estadia.corrigir_entrada': corrigirEntrada,
  'estadia.encerrar': encerrarEstadia,
  'estadia.cancelar': cancelarEstadia,
  'estadia.trocar_suite': trocarSuite,
  'suite.iniciar_limpeza': iniciarLimpeza,
  'suite.concluir_limpeza': concluirLimpeza,
  'suite.bloquear': bloquearSuite,
  'suite.liberar': liberarSuite,
}
