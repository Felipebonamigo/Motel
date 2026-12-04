# Roteiro — Fases 2 a 6

> Estas fases **não** têm plano de execução ainda, de propósito: dependem do que o piloto ensinar e das respostas do questionário.
> Cada uma começa com **uma sessão do modelo forte** que: (1) lê este roteiro, o design, a especificação e o que o piloto mostrou; (2) escreve a especificação que falta em `docs/especificacao/`; (3) escreve o plano em `docs/superpowers/plans/` no mesmo formato das Fases 0–1C. Só então modelos mais simples executam.
> O que está escrito aqui são decisões já tomadas e perguntas já conhecidas, para essa sessão não começar do zero.

## Ordem sugerida

**Decidido pelo dono do projeto em 2026-12-04:** o sistema controla a automação do motel (portão, energia, sensores). Por isso a ordem é `6 → 2 → 3 → 4`, com `5` entrando se o piloto mostrar necessidade. Os números são nomes de fase, não posição.

Uma resposta do questionário ainda muda a ordem:

- **A6 (emite nota todo dia):** a Fase 3 precisa estar pronta antes de desligar o sistema atual; ela passa à frente da Fase 2.

O sistema atual do piloto só é desligado quando a Fase 6 cobrir a automação que ele usa hoje (e a Fase 3, se A6 exigir). Até lá, os dois rodam em paralelo.

## Fase 2 — Dono no controle

**Objetivo:** o dono abre o celular e sabe se a noite está indo bem e se alguém está desviando.

| Item | Decisões já tomadas | Em aberto |
|---|---|---|
| Painel do dono (celular) | Só leitura; mesmas tabelas, agregadas. Ocupação agora, faturamento do dia/semana/mês, giro, ticket, consumo, diferenças de caixa. Acima de ~2.000 estadias por consulta, agregar em view no banco. | Quais números ele olha primeiro (C7). |
| Alertas | Tabela `alertas` (somente-acréscimo), gerados por rotina agendada no banco. Tipos iniciais: suíte excedida há N min, conta pedida há N min, limpeza acima de N min, diferença de caixa acima de X, descontos/estornos/cancelamentos acima de X por turno, correção de horário. | Canal: push do PWA (iOS exige app instalado e 16.4+) ou WhatsApp (custo por mensagem). |
| Antifraude | Cruzar `limpezas` × `estadias`: limpeza sem estadia = possível uso sem registro. Relatório de exceções por operador: cancelamentos, estornos, descontos, correções de horário, trocas de suíte, PIN incorreto. Tudo já está em `eventos`. | Sensor de porta dá a prova definitiva, mas é Fase 6. |
| Depois do encerramento | Venda avulsa e estorno de pagamento como operações novas e registradas (estadia encerrada continua sem reabrir). | — |
| Placa opcional | Tabela `estadia_identificadores`, cifrada (pgcrypto com chave fora do banco), leitura só por comando auditado, apagamento automático em prazo curto. **Só se** F1 mostrar que é indispensável e o advogado concordar. | Prazo de retenção; base legal. |
| Fila de impressão | Tabela `trabalhos_impressao` com o `DocumentoImpressao` que já existe; o navegador imprime agora, o agente local (Fase 6) passa a consumir a fila. | — |
| Segundo fator | TOTP do Supabase Auth obrigatório para `dono` e `gerente`. | — |
| Estoque simples | Entrada, saída por consumo, contagem. | Se o piloto quer (não estava nas reclamações). |
| Exportação | CSV de estadias, pagamentos, turnos, eventos (sem dado de pessoa: não existe). | — |

**Architectural nesta fase:** `alertas`, `estadia_identificadores`, rotina agendada, MFA, qualquer RLS nova.

## Fase 3 — Fiscal por API

**Objetivo:** emitir os documentos fiscais sem o operador sair da tela de recebimento.

- **Decisão:** nunca falar direto com SEFAZ/prefeitura. Provedor por API atrás de uma interface própria `ProvedorFiscal { emitir, consultar, cancelar }`. Primeiro provedor: Focus NFe; alternativa mapeada: Nuvem Fiscal. Trocar de provedor = trocar um adaptador.
- **Modelo:** hospedagem é serviço (ISS, NFS-e nacional); consumo é mercadoria (ICMS, NFC-e). `produtos.tipo_fiscal` já existe para isso. Tabela `notas_fiscais` (somente-acréscimo + status), ligada à estadia.
- **Fluxo:** emissão **assíncrona**, depois do encerramento. A estadia nunca fica presa esperando a nota. Fila com reenvio, painel de pendências, cancelamento dentro do prazo legal.
- **Por motel:** certificado A1 e credenciais do provedor guardados fora do banco de negócio (cofre do Supabase / variável cifrada), nunca no navegador.
- **Custo:** o provedor cobra por CNPJ e por documento; num motel de giro alto, a nota pode custar tanto quanto a assinatura. O preço do SaaS precisa de uma faixa "com fiscal".
- **Calendário:** NFS-e nacional obrigatória para o Simples; IBS/CBS em teste em 2026 e entrando para Simples/MEI em 2027. Conferir as datas na sessão de detalhamento: mudam.
- **Portão de entrada:** bloco E do questionário respondido pelo contador do motel. Sem isso, não detalhar.
- **Architectural:** tudo (integração externa, dinheiro, dado fiscal; CPF na nota é dado pessoal: guardar o mínimo, só o que a lei exige, e nunca ligado ao histórico de estadias além da própria nota).

## Fase 4 — Virar SaaS

**Objetivo:** o segundo motel entra sem o desenvolvedor na sala, paga sozinho, e a indicação do amigo é calculada sozinha.

| Item | Decisões já tomadas | Em aberto |
|---|---|---|
| Entrada de novo motel | Cadastro → assistente (suítes, produtos, equipe, tarifas com modelos prontos) → período de teste. A tenância já está pronta desde a Fase 0. | Teste grátis de quantos dias. |
| Cobrança | Asaas (assinatura recorrente por boleto/Pix/cartão, webhook de pagamento). Alternativa: Efí. Atraso: aviso → modo somente leitura → suspensão. **Nunca apagar** dados de motel inadimplente dentro do prazo do contrato. | Preço. |
| Preço | Concorrentes web novos já publicam R$ 199 (até 10 suítes), R$ 299 (até 20) e R$ 449 (até 40). Não dá para ganhar só por ser mais barato que R$ 400: o argumento é celular + controle do dono + auditoria. **Preço inicial decidido em 2026-12-04: R$ 299,90/mês por motel.** Fiscal e implantação de automação como adicionais. | Se haverá faixa por número de suítes (um concorrente cobra R$ 199 até 10 suítes: motel pequeno compara); preço do adicional fiscal e da implantação. |
| Indicação | Tabela `indicacoes` (motel indicado → quem indicou, percentual, prazo). Forma preferida: crédito na mensalidade de quem indicou; excedente pago à empresa dele contra nota. Split do Asaas exige conta Asaas do parceiro. | Percentual e prazo (F6); acordo **por escrito** antes do segundo cliente. |
| Papéis | Novo papel de plataforma (suporte), fora de `membros`, com acesso auditado e por tempo limitado. | Architectural. |
| Jurídico | Termos de uso, política de privacidade, acordo de tratamento de dados (o motel é o controlador; a plataforma é a operadora), aviso de privacidade modelo para o motel afixar. Registro da marca no INPI (classes 42 e 9). | Advogado. |
| Operação | Página de status, backup com restauração testada (PITR do Supabase), runbook de incidente, suporte por WhatsApp. | — |
| Nome e marca | Nome próprio; nada que lembre o sistema atual do piloto. | Escolher e buscar no INPI antes de divulgar. |

**Portão de entrada:** piloto rodando 30 dias com fechamento de caixa batendo; CNPJ e contador do lado do desenvolvedor; acordo de indicação assinado.

## Fase 5 — Contingência sem internet

**Objetivo:** a recepção não para quando a internet cai por alguns minutos.

- **Antes de programar:** medir no piloto quantas vezes e por quanto tempo a internet cai **com o roteador 4G instalado**. Se a resposta for "quase nunca", esta fase não se paga.
- **Desenho já preparado:** todo comando já tem `id` gerado no cliente (idempotência) e campo `ocorridoEm`. A fila offline é: guardar comandos no IndexedDB, mostrar a tela com estado otimista, reenviar em ordem quando a rede voltar.
- **Regras a decidir (modelo forte):** quais comandos valem offline (provável: entrada, consumo, pedir conta, limpeza; **não**: publicar tabela, cadastros, fechar turno); como o servidor valida `ocorridoEm` (limite de atraso, relógio do dispositivo); o que fazer com conflito (dois terminais abriram a mesma suíte); recebimento offline em dinheiro (o valor oficial é calculado depois: e se divergir do que o operador cobrou?).
- **Riscos conhecidos:** o Safari pode limpar o IndexedDB depois de 7 dias sem uso; um só terminal offline é simples, vários é um problema de sincronização de verdade. Se o piloto tiver mais de um terminal, considerar o agente local (Fase 6) como ponto de sincronização na rede do motel.
- **Architectural:** tudo.

## Fase 6 — Agente local e automação

**Objetivo:** o sistema controla o motel: impressora térmica sem diálogo do navegador, portão, energia das suítes e sensores de porta. **É requisito do produto e a primeira fase depois do MVP.**

**O que já dá para fazer durante as Fases 0–1C (humano, sem código):** responder os blocos A e D do questionário com fotos das placas, do quadro e do portão; descobrir de quem é o equipamento; pedir ao eletricista do motel um desenho de como está ligado hoje. Sem isso a sessão de detalhamento não começa.

**Dois caminhos, escolhidos pelo levantamento:**

| Situação encontrada | Caminho |
|---|---|
| Placas são do motel, de fabricante com manual/protocolo público | O agente local fala com elas |
| Placas são do fornecedor atual (comodato) ou de protocolo fechado | Placas de relé e de entradas comuns de mercado (rede ou USB), instaladas por eletricista. **Não** decifrar protocolo de terceiro: risco jurídico e quebra da "sala limpa" |

**Comercial:** implantação de automação tem custo de equipamento e instalação por motel. Não cabe na mensalidade de R$ 299,90: cobrar implantação à parte (decidir na Fase 4).

- **Desenho:** um programa pequeno instalado num computador do motel. Ele **só faz conexões de saída** para a API (nada de abrir porta no roteador), autentica como `dispositivo` com chave própria e revogável, e executa `comandos_dispositivo` (imprimir, abrir portão, ligar energia) e envia `eventos_dispositivo` (porta abriu, impressora sem papel).
- **Ordem interna:** (1) impressão ESC/POS pela fila da Fase 2; (2) leitura de sensores (só leitura: alimenta o antifraude); (3) acionamento de portão e energia.
- **Regra de segurança:** falha do agente, da internet ou do servidor **nunca** tranca ninguém nem corta energia de suíte ocupada. O estado seguro é "portão abre por botão físico, energia ligada". Todo acionamento é evento auditado.
- **Antes de programar:** bloco D do questionário + visita com fotos; descobrir se as placas instaladas são do motel, de que fabricante, e se têm protocolo documentado. Se forem proprietárias do fornecedor atual, o caminho é placa de relés comum de mercado, instalada por eletricista.
- **Fora, salvo parecer do advogado:** leitura automática de placa e qualquer imagem de pessoa ou veículo.
- **Architectural:** tudo (integração de hardware, novo tipo de ator, segurança física).

## O que não está em fase nenhuma (anotado para não se perder)

Reservas online e integração com guias de motéis; cardápio digital na suíte por QR; programa de fidelidade (conflita com "não guardar hóspede": exigiria desenho próprio); preço dinâmico por ocupação; aplicativo nativo; multiunidade com painel consolidado para redes.
