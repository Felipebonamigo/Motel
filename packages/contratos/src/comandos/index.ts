import type { z } from 'zod'
import type { TipoComando } from '../permissoes.js'
import { DadosCategoriaSalvar, DadosMotivoSalvar, DadosProdutoSalvar, DadosSuiteSalvar } from './cadastro.js'
import {
  DadosEstadiaAbrir,
  DadosEstadiaAjustar,
  DadosEstadiaAlterarPessoas,
  DadosEstadiaCancelar,
  DadosEstadiaCorrigirEntrada,
  DadosEstadiaEncerrar,
  DadosEstadiaEstornarConsumo,
  DadosEstadiaLancarConsumo,
  DadosEstadiaProrrogar,
  DadosEstadiaSolicitarConta,
  DadosEstadiaTrocarSuite,
} from './estadia.js'
import { DadosMembroAlterar, DadosMembroCriar, DadosMembroDefinirPin } from './membro.js'
import { DadosMotelConfigurar } from './motel.js'
import { DadosSuiteBloquear, DadosSuiteConcluirLimpeza, DadosSuiteIniciarLimpeza, DadosSuiteLiberar } from './suite.js'
import { DadosTabelaPublicar, DadosTabelaSalvarRascunho } from './tabela.js'
import { DadosCaixaMovimentar, DadosTurnoAbrir, DadosTurnoFechar } from './turno.js'

export { DadosMotelConfigurar } from './motel.js'
export { TIPOS_MOTIVO } from './cadastro.js'

/** Schema de `dados` de cada comando (04-comandos-e-api.md §3). */
const ESQUEMAS = {
  'motel.configurar': DadosMotelConfigurar,
  'membro.criar': DadosMembroCriar,
  'membro.alterar': DadosMembroAlterar,
  'membro.definir_pin': DadosMembroDefinirPin,
  'categoria.salvar': DadosCategoriaSalvar,
  'suite.salvar': DadosSuiteSalvar,
  'produto.salvar': DadosProdutoSalvar,
  'motivo.salvar': DadosMotivoSalvar,
  'tabela.salvar_rascunho': DadosTabelaSalvarRascunho,
  'tabela.publicar': DadosTabelaPublicar,
  'turno.abrir': DadosTurnoAbrir,
  'turno.fechar': DadosTurnoFechar,
  'caixa.movimentar': DadosCaixaMovimentar,
  'estadia.abrir': DadosEstadiaAbrir,
  'estadia.lancar_consumo': DadosEstadiaLancarConsumo,
  'estadia.estornar_consumo': DadosEstadiaEstornarConsumo,
  'estadia.alterar_pessoas': DadosEstadiaAlterarPessoas,
  'estadia.solicitar_conta': DadosEstadiaSolicitarConta,
  'estadia.prorrogar': DadosEstadiaProrrogar,
  'estadia.ajustar': DadosEstadiaAjustar,
  'estadia.trocar_suite': DadosEstadiaTrocarSuite,
  'estadia.corrigir_entrada': DadosEstadiaCorrigirEntrada,
  'estadia.encerrar': DadosEstadiaEncerrar,
  'estadia.cancelar': DadosEstadiaCancelar,
  'suite.iniciar_limpeza': DadosSuiteIniciarLimpeza,
  'suite.concluir_limpeza': DadosSuiteConcluirLimpeza,
  'suite.bloquear': DadosSuiteBloquear,
  'suite.liberar': DadosSuiteLiberar,
} satisfies Record<TipoComando, z.ZodType>

// Partial ate a Fase 1B (Task 17) devolver a exigencia de completude: tipo sem schema vira 400.
export const ESQUEMAS_DADOS: Partial<Record<TipoComando, z.ZodType>> = ESQUEMAS

export type DadosDe<T extends TipoComando> = z.infer<(typeof ESQUEMAS)[T]>
