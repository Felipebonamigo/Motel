# Questionário do motel piloto

> Para levar à conversa com o dono. Não precisa ser de uma vez: o bloco A é o que trava decisões; o resto pode vir por mensagem, foto e áudio.
> **Não anote aqui nome de cliente, placa, CPF nem nada que identifique hóspede.** Foto de relatório do sistema atual: cobrir ou cortar qualquer dado de pessoa antes de guardar.
> **O repositório é público.** As respostas **não** entram neste arquivo: vão para uma cópia em `docs/descoberta/respostas/` (pasta fora do git). Contrato, faturamento, perdas e cidade do motel são dados comerciais dele, não nossos para publicar.
> As respostas viram parâmetro, vetor de teste ou decisão de fase.

## A. Bloqueantes — responder antes de começar a escrever código

| # | Pergunta | O que muda | Resposta |
|---|---|---|---|
| A1 | **A automação do motel (portão, energia da suíte, sensores de porta, luz de livre/ocupado) depende do sistema atual?** Se o sistema atual for desligado, o portão abre? As suítes ficam com energia? | O nosso sistema **vai** controlar a automação (decidido); a resposta diz o que ele precisa assumir e até quando o sistema atual tem de ficar ligado em paralelo. É a pergunta mais importante da lista, junto com A2, D5 e D6. | |
| A2 | As placas de automação, o totem e as câmeras são do motel ou do fornecedor (comodato)? | Se são do fornecedor, saem junto com ele. | |
| A3 | Qual plano está contratado e o que entra nos ~R$ 400/mês? Tem fidelidade, multa de saída ou cláusula de sigilo/exclusividade? (Pedir o contrato.) | Data possível de troca; risco jurídico. | |
| A4 | Dá para exportar o histórico (produtos, tabela de preços, caixa)? Em que formato? | Se não der, o cadastro inicial é feito à mão (é pequeno). | |
| A5 | Quantas suítes, em quantas categorias? | Tamanho do cadastro e faixa de preço do SaaS. | |
| A6 | Em que cidade/UF fica o motel? Que documento fiscal emite hoje: nota de serviço da hospedagem, cupom do consumo, os dois, nenhum? Quantos por mês? | Decide se a Fase 3 (fiscal) é obrigatória **antes** de desligar o sistema atual, e o custo por nota. | |
| A7 | Ele topa rodar 30 dias com os dois sistemas em paralelo, comparando o fechamento de caixa todo dia? | É a condição do piloto. | |
| A8 | O que ele usa todo dia no sistema atual, o que nunca usa, e o que mais o irrita? | Confirma o recorte do MVP. | |

## B. Tabela de preços — responder antes do piloto (vira parâmetro do motor e vetor de teste)

Pedir **foto da tabela afixada** e, se possível, um relatório de preços do sistema atual.

| # | Pergunta | Vira | Resposta |
|---|---|---|---|
| B1 | Tabela completa: categorias, períodos (2h, 3h, 12h…), faixas de horário, dias da semana, pernoite, diária. | linhas de tarifa | |
| B2 | O cliente escolhe o período na entrada, o sistema calcula na saída, ou os dois? | `modo_cobranca` | |
| B3 | Quantos minutos de tolerância na saída? Passou da tolerância, cobra desde o fim do período ou só o que passou dela? | `toleranciaMin` (o v1 cobra desde o fim do período) | |
| B4 | Hora adicional: por hora cheia, meia hora ou 15 minutos? Valor fixo ou percentual? Muda no fim de semana? | `fracaoMin`, `excedente` | |
| B5 | Existe conversão automática (ex.: passou de 6h vira 12h/pernoite)? Existe teto ("nunca cobrar mais que o período maior")? Como resolve hoje quem fica 5h50? | `conversao`, `teto` | |
| B6 | Pernoite: a partir de que hora pode entrar, até que hora pode sair? Quem chega antes da janela paga como? | linha de pernoite | |
| B7 | Estadia que atravessa a meia-noite ou a virada para o fim de semana: vale o preço da hora em que entrou? | o v1 usa sempre o instante da entrada | |
| B8 | Feriado e véspera cobram como fim de semana? Há datas com preço próprio (12/06, 31/12, carnaval)? Quais feriados locais contam? | `datasEspeciais` | |
| B9 | Pessoa adicional: quanto, valor fixo ou percentual, a partir de quantas pessoas? Incide nas horas adicionais? | `pessoaExtra` | |
| B10 | Depois de pedir a conta, quantos minutos o cliente tem para sair sem voltar a cobrar? | `congelamento_min` | |
| B11 | Troca de suíte para outra categoria: mantém o preço ou recalcula? Desistência logo após entrar: cobra? | regra de `trocar_suite` / `cancelar` | |
| B12 | Cinco casos reais para conferir no simulador: "entrou tal dia e hora, saiu tal hora, N pessoas, pagou R$ X de hospedagem". | vetores de teste do piloto | |

## C. Operação

| # | Pergunta | Resposta |
|---|---|---|
| C1 | Onde o cliente paga (suíte, portaria)? Quais formas aceita? Maquininha avulsa ou integrada? Pix com QR fixo ou gerado por venda? | |
| C2 | A conferência do frigobar acontece antes do pagamento? Quem faz? Quanto demora? O que acontece quando acham consumo depois que o cliente saiu? | |
| C3 | Limpeza: quem avisa a camareira, quanto tempo leva, tem vistoria? A camareira usaria o celular? O Wi-Fi alcança os corredores? | |
| C4 | Turnos: horários, quantas pessoas, fundo de troco, sangrias, quem confere o caixa. Fechamento às cegas (o operador declara sem ver o esperado) seria aceito? | |
| C5 | Quem pode dar desconto, cortesia, cancelar, estornar? Hoje isso pede senha de gerente? | |
| C6 | Que perdas ou fraudes já viveu (suíte usada sem registro, estorno indevido, sangria sem controle)? | |
| C7 | Que relatórios olha todo dia? O que sente falta? Gostaria de ver o quê pelo celular? | |
| C8 | Aceita reserva? Por onde? (Fora do MVP; só para saber.) | |
| C9 | Cobra taxa de serviço sobre consumo? Tem consumação mínima? Funcionário consome com desconto? | |
| C10 | Números da casa: entradas por dia em dia útil e no sábado, ticket médio, quanto do faturamento é consumo. | |
| C11 | Que palavras a equipe usa (suíte/apartamento, pernoite, hora adicional, sangria…)? Conferir com `docs/especificacao/01-glossario-e-estados.md`. | |
| C12 | Os funcionários têm login individual hoje? Haveria resistência a cada um ter o seu? | |

## D. Equipamento (pedir fotos das etiquetas)

| # | Pergunta | Resposta |
|---|---|---|
| D1 | Internet: operadora, velocidade, já caiu? Tem 4G de reserva? (O MVP precisa de internet; a recomendação é um roteador com chip 4G de contingência.) | |
| D2 | Computador da recepção: Windows qual, idade, quantos terminais, nobreak? | |
| D3 | Impressoras: marca/modelo, onde ficam, USB ou rede, papel 80 ou 58 mm, tem guilhotina? O que é impresso hoje e o cliente recebe papel? | |
| D4 | O que acontece hoje quando o computador ou a internet caem? | |
| D5 | Portão: tipo, marca do motor, como abre hoje (botão, controle, sistema)? Cada suíte tem garagem? | |
| D6 | Placas de automação: marca/modelo, quantas, como falam com o computador? Existe manual? Quem instalou e quem dá manutenção? | |
| D7 | Câmeras: quantas, onde, quem acessa, por quanto tempo grava? Alguma lê placa? | |

## E. Fiscal — levar ao contador do motel

| # | Pergunta | Resposta |
|---|---|---|
| E1 | Regime tributário e CNAE. | |
| E2 | O município já emite pela NFS-e nacional? Código de serviço e alíquota de ISS da hospedagem. | |
| E3 | Consumo (frigobar/cardápio): emite NFC-e? NCM/CFOP/CST dos itens, substituição tributária de bebidas. | |
| E4 | Pode emitir sem CPF do cliente? A partir de que valor a UF exige identificação? | |
| E5 | Uma nota por conta fechada, ou hospedagem e consumo em documentos separados? Como ficam desconto, cortesia, hora adicional e pessoa extra? | |
| E6 | Certificado A1: quem tem, validade, aceita enviar ao provedor de emissão? | |
| E7 | Reforma tributária: como o motel fica em 2027 (CBS/IBS)? | |

## F. Privacidade, jurídico e parceria

| # | Pergunta | Por quê | Resposta |
|---|---|---|---|
| F1 | O motel registra placa hoje? Para quê? Por quanto tempo precisa dela depois da saída? | O MVP **não guarda** placa nem dado de hóspede. Se for indispensável, entra na Fase 2, cifrada e com prazo curto. | |
| F2 | Como confere a idade? Já houve fiscalização ou autuação? | O MVP registra só "maioridade conferida", sem guardar documento. | |
| F3 | Já recebeu pedido de informação de cônjuge, advogado, polícia ou juiz? Como respondeu? | Desenho da auditoria e dos acessos. | |
| F4 | Com que frequência o cliente pede CPF na nota? | Fase 3. | |
| F5 | Aceita ser citado como cliente de referência? Com o nome do motel? | Venda para outros motéis. | |
| F6 | A indicação: prefere crédito na mensalidade, pagamento à empresa dele (contra nota) ou outra forma? Qual percentual e por quanto tempo ele imagina? | Acordo por escrito antes de vender para o segundo motel. | |
| F7 | Ele conhece outros donos de motel que topariam testar? Quantos? | Tamanho real do primeiro mercado. | |

## Depois da conversa

1. Copiar este arquivo para `docs/descoberta/respostas/` e preencher lá. **Sem commit**: a pasta está no `.gitignore`. Guardar uma cópia fora da máquina (o git não protege esse arquivo).
2. Se A1 = "depende", ou A6 = "emite nota todo dia e não pode parar": abrir uma sessão com o modelo forte **antes** de seguir, para rever a ordem das fases (`docs/PLANO.md`, seção "Portões").
3. As respostas de B viram: a tabela real do piloto (cadastrada pela tela de tarifas) e, se alguma regra não couber no motor v1, um pedido de mudança de motor (architectural: modelo forte, novos vetores).
