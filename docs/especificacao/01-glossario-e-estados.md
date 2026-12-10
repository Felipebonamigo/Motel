# 01 — Glossário e máquinas de estado

> Vocabulário único do projeto. Código, banco, telas e conversas usam **estas** palavras.
> Identificadores: português sem acento (`estadia`, `suite`, `turno`). Texto de tela: português com acento.
> Termo novo entra aqui antes de entrar no código.

## 1. Glossário

| Termo | Significado | No código |
|---|---|---|
| Motel | O estabelecimento cliente; é o *tenant* | `moteis`, `motelId` |
| Membro | Vínculo de um usuário com um motel, com um papel | `membros` |
| Papel | `dono`, `gerente`, `recepcao`, `camareira` | `Papel` |
| Categoria | Tipo de suíte (Standard, Luxo…); define o preço | `categorias` |
| Suíte | Unidade vendida | `suites` |
| Estadia | Uma ocupação de uma suíte, da entrada à saída | `estadias` |
| Entrada / Saída | Instantes de início e fim da estadia | `entrada_em`, `saida_em` |
| Tabela de preços | Documento versionado com todas as linhas de tarifa | `tabelas_preco` |
| Linha de tarifa | Uma oferta: categoria + modalidade + janela de entrada + preço + regras | `LinhaTarifa` |
| Modalidade | `periodo`, `pernoite`, `diaria` | `modalidade` |
| Janela de entrada | Faixa da semana em que a linha vale, avaliada no instante da entrada | `janelasEntrada` |
| Excedente | Tempo além do incluído na linha; cobrado em frações | item `excedente` |
| Tolerância | Minutos perdoados depois do término | `toleranciaMin` |
| Conversão | Troca automática de linha a partir de N minutos (ex.: 6h vira 12h) | `conversao` |
| Teto | Nunca cobrar mais que a linha de conversão | `conversao.teto` |
| Contratado / Automático | Quem escolhe a linha: o cliente na entrada / o sistema | `modo_cobranca` |
| Conta solicitada | Cliente pediu a conta; a tarifa congela por N minutos | `conta_solicitada_em` |
| Prorrogar | Cliente pediu a conta e decidiu ficar | `estadia.prorrogar` |
| Consumo | Item de frigobar ou cardápio lançado na estadia | `consumos` |
| Estorno | Anulação de um consumo, com motivo | `estornado_em` |
| Ajuste | Desconto ou acréscimo manual na conta, com motivo | `ajustes` |
| Total da conta | Hospedagem + consumos + ajustes, calculado pelo servidor; o que o cliente paga (sem o troco) | `totalCentavos` |
| Turno | Período de trabalho de um operador no caixa | `turnos` |
| Fundo de troco | Dinheiro com que o turno começa | `fundo_troco_centavos` |
| Sangria / Suprimento / Despesa | Retirada / reforço / pagamento em dinheiro pelo caixa | `movimentos_caixa` |
| Fechamento cego | Operador declara os valores sem ver o esperado | `fechamento_cego` |
| Diferença de caixa | Declarado − esperado | `diferenca_centavos` |
| Limpeza | Trabalho da camareira entre duas estadias | `limpezas` |
| Aprovação | Liberação por PIN de gerente/dono para ação sensível | `aprovacao` |
| Evento | Registro imutável de algo que aconteceu | `eventos` |
| Comando | Pedido de escrita enviado à API | `comandos` |
| Dispositivo | Navegador/terminal identificado | `dispositivos` |
| Giro | Estadias ÷ suítes num período | relatório |

Termos proibidos por privacidade: o sistema **não tem** "cliente", "hóspede cadastrado", "ficha" nem "histórico por pessoa". Estadia não tem nome, CPF, telefone ou documento.

## 2. Estados da suíte

```
            estadia.abrir                estadia.solicitar_conta
  livre ───────────────────► ocupada ───────────────────────────► conta_solicitada
    ▲                           ▲  │                                   │   │
    │                           │  └──── estadia.prorrogar ◄───────────┘   │
    │ suite.concluir_limpeza    │                                          │
    │                           │        estadia.encerrar / estadia.cancelar (dos dois estados)
 em_limpeza ◄──────────────── suja ◄───────────────────────────────────────┘
            suite.iniciar_limpeza ▲ │
                                  │ └── suite.bloquear ──► manutencao
                                  └──── suite.liberar ◄────────┘
  livre ── suite.bloquear ──► manutencao
```

| De | Comando | Para |
|---|---|---|
| `livre` | `estadia.abrir` | `ocupada` |
| `ocupada` | `estadia.solicitar_conta` | `conta_solicitada` |
| `conta_solicitada` | `estadia.prorrogar` | `ocupada` |
| `ocupada`, `conta_solicitada` | `estadia.encerrar`, `estadia.cancelar` | `suja` |
| `ocupada`, `conta_solicitada` | `estadia.trocar_suite` (suíte de origem) | `suja` |
| `livre` | `estadia.trocar_suite` (suíte de destino) | status da origem |
| `suja` | `suite.iniciar_limpeza` | `em_limpeza` |
| `em_limpeza` | `suite.concluir_limpeza` | `livre` |
| `livre`, `suja` | `suite.bloquear` | `manutencao` |
| `manutencao` | `suite.liberar` | `suja` |

Regras:

- Toda transição passa por `mudarStatusSuite`; não existe `update suites set status` solto.
- **"Excedida" não é estado.** É derivado na tela: `agora > fimPrevisto` da prévia do motor. Idem "congelamento estourado".
- Nenhum estado muda sozinho com o tempo. Tempo gera destaque visual (e, na Fase 2, alerta), nunca transição.

## 3. Estados da estadia

`aberta` → `encerrada` (`estadia.encerrar`) ou `cancelada` (`estadia.cancelar`). Sem volta: estadia encerrada não reabre no MVP. Erro depois do encerramento se corrige com nova operação registrada (Fase 2: venda avulsa / estorno de pagamento).

## 4. Estados do turno

`aberto` → `fechado` (`turno.fechar`). Um aberto por operador por motel. Sem reabertura.

## 5. Cores e rótulos da suíte na tela (fonte única; acessível sem depender só de cor)

| Status | Rótulo | Cor (token) | Ícone |
|---|---|---|---|
| `livre` | Livre | `--verde` | círculo vazio |
| `ocupada` | Ocupada | `--vermelho` | cama |
| `conta_solicitada` | Conta | `--ambar` | recibo |
| `suja` | Suja | `--marrom` | gota |
| `em_limpeza` | Limpando | `--azul` | vassoura |
| `manutencao` | Manutenção | `--cinza` | chave |

Suíte `ocupada` com tempo excedido ganha borda pulsante e o rótulo "Excedida" **junto** do rótulo de status.
