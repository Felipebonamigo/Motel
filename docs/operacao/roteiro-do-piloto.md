# Roteiro do piloto — para o dono do motel

Este roteiro leva o motel do primeiro acesso até 30 dias de uso em paralelo com o sistema atual.
Siga na ordem. Nada aqui exige conhecimento técnico, a não ser a parte de colocar o sistema no ar,
que é do desenvolvedor (veja `deploy.md`).

## 1. Antes de começar

- Tenha em mãos a tabela de preços atual do motel, a lista de suítes com a categoria de cada uma, a
  lista de produtos do frigobar com o preço, e a lista da equipe (nome e função).
- Reserve cerca de duas horas, com calma, para o cadastro.
- Entre com o login de **dono**. O dono é o único que publica a tabela de preços.

## 2. Cadastrar o motel

Use o menu do sistema, nesta ordem.

1. **Suítes**: cadastre cada suíte e a categoria dela (por exemplo Standard e Luxo).
2. **Produtos**: cadastre cada item vendido, com o preço em reais.
3. **Equipe**: crie o login de cada pessoa e escolha a função (gerente, recepção, camareira). A
   camareira nunca vê valores em dinheiro.
4. **Motivos**: confira os motivos de desconto, acréscimo, cancelamento, sangria e demais ações
   sensíveis. Ajuste os textos ao jeito do motel.
5. **Tarifas**: monte a tabela de preços (veja a próxima seção).
6. **Meu PIN**: defina o seu PIN e peça ao gerente que defina o dele. O PIN autoriza ações
   sensíveis, como sangria e desconto. Não compartilhe e não anote em lugar visível.
7. **Configurações**: confira o fuso, o tempo de congelamento da conta e o fechamento do caixa. Com o
   fechamento "cego", quem fecha o turno conta o dinheiro sem ver quanto o sistema espera.

## 3. Tarifas: conferir 5 casos reais no simulador

Na tela **Tarifas**, toque em **Editar tabela**. O que você muda fica em rascunho e não afeta
ninguém até clicar em **Publicar**.

Antes de publicar, use o **Simulador** (na própria tela) com 5 casos que já aconteceram no motel e
cujo valor cobrado você conhece bem. Escolha casos diferentes entre si:

1. Uma estadia curta, dentro do período mínimo, em dia de semana.
2. Uma estadia que passou do período e cobra excedente.
3. Uma estadia com pessoa extra.
4. Uma noite (pernoite ou diária) em fim de semana.
5. Uma estadia em feriado ou data especial, se o motel tiver preço diferente.

Para cada caso, informe categoria, entrada, saída e número de pessoas, e compare o total do simulador
com o que o motel realmente cobraria. **Se qualquer um dos 5 divergir, não publique.** Corrija a
tabela e simule de novo. Só depois clique em **Publicar** e confirme. Estadias já em andamento
continuam na tabela antiga.

## 4. Instalar no celular e no computador

O sistema funciona como aplicativo, sem loja de aplicativos.

- **Computador (Chrome ou Edge):** abra o endereço do sistema, clique no ícone de instalar na barra
  de endereço (ou no menu, "Instalar aplicativo") e confirme. Ele passa a abrir em janela própria.
- **Celular Android (Chrome):** abra o endereço, toque no menu (três pontos) e em "Instalar
  aplicativo" ou "Adicionar à tela inicial".
- **iPhone (Safari):** abra o endereço, toque em Compartilhar e em "Adicionar à Tela de Início".

Depois de instalar, entre uma vez com internet. O código do motel, o seu usuário e a sua senha
aparecem na tela de entrada.

## 5. Se a internet cair

O sistema mostra um aviso de "sem conexão" e continua mostrando o que já estava na tela, mas **não
registra nada novo sem internet**.

1. Ligue o **roteador 4G** reserva (ou use o compartilhamento de internet do celular). Em geral isso
   resolve em poucos minutos.
2. Enquanto não voltar, **anote no papel**: suíte, horário de entrada, horário de saída, consumo e
   forma de pagamento de cada movimento.
3. Quando a internet voltar, lance tudo no sistema. Para entradas e saídas que já aconteceram, use a
   ação **Corrigir horário** no painel da suíte, para o horário real ficar registrado e a conta sair
   certa. Peça ao gerente para conferir a conta antes de encerrar.
4. Não registre a mesma estadia duas vezes. Se ficar em dúvida, confira o mapa antes de lançar.

## 6. Os 30 dias em paralelo

Durante 30 dias o motel usa o **sistema novo e o sistema atual ao mesmo tempo**. O atual continua
sendo a referência oficial até o fim do período.

- Todo movimento é lançado nos dois.
- **Todo dia, ao fechar o turno**, compare o fechamento de caixa dos dois sistemas: total recebido,
  recebido por forma (dinheiro, Pix, débito, crédito) e número de estadias. Os números devem ser
  iguais.
- Anote no papel (ou numa planilha sua) a data, os dois totais e a diferença, se houver.
- Qualquer diferença deve ser explicada no mesmo dia. Veja em **Auditoria** o que foi feito em cada
  estadia, e em **Turnos** e **Dia** o resumo conferido pelo gerente.
- Só encerre o uso do sistema atual quando os fechamentos baterem por dias seguidos e o gerente
  confirmar que a equipe está à vontade. Se aparecer diferença sem explicação, o piloto continua em
  paralelo.

## 7. Pendências que dependem do dono

<!-- PENDENCIAS -->
