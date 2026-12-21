# Guia de uso — Site de gestão CardGraf SG

Guia para usar o site no dia a dia, sem termos técnicos. Se você só quer
usar, é este documento — o resto da documentação é para quem mexe no código.

## O que é

É o site interno da CardGraf para acompanhar a prospecção (as lojas que
você está chamando), os produtos e fornecedores e o resumo do dia, no lugar
da planilha. A planilha continua existindo como cópia de segurança; o site
não escreve nela. Só entram a administradora e o parceiro convidado, cada
um com seu usuário e senha.

## Primeiro acesso (administradora)

1. Abra o endereço do site.
2. Na primeira vez, a tela pede para **criar o acesso da administradora**:
   seu nome, um usuário (sem espaços) e uma senha de pelo menos 8
   caracteres. Embaixo do campo da senha, a tela conta quantos caracteres
   você já digitou e quantos faltam; o botão **Mostrar** ao lado do campo
   exibe a senha para conferir antes de enviar.
3. Depois de criado, esse formulário some para sempre: as próximas entradas
   são pela tela de login. Não existe senha padrão nem senha que outra
   pessoa saiba.

Guarde a senha num lugar seguro: nesta versão não há "esqueci minha
senha". Se esquecer, a recuperação exige mexer direto no banco de dados —
fale com quem cuida do site antes de tentar qualquer outra coisa.

## Convidar o parceiro

1. Entre como administradora e abra a aba **Usuários** (só você vê essa
   aba).
2. Informe o nome e o usuário que o parceiro vai usar e toque em gerar o
   convite.
3. O site mostra um **código** uma única vez. Envie o código e o usuário
   para ele por um canal privado (ex.: WhatsApp direto).
4. Ele abre o site, toca em "Tenho um convite", informa usuário, código e
   cria a própria senha.

Cuidados com o convite:

- O código vale **7 dias** e só pode ser usado **uma vez**.
- Gerar um convite novo para o mesmo usuário invalida o anterior.
- Se o código vazar antes do uso, gere outro — o antigo para de valer.

O parceiro pode ver, criar, editar e excluir lojas e produtos, igual a
você. Só a administradora vê a aba Usuários, gera convites, desconecta
aparelhos e exclui usuários.

## Aba Resumo

Mostra como está a prospecção: total de lojas, quantas são de WhatsApp e
quantas de Instagram (DM), quantas estão em cada situação, quantas ainda
não foram contatadas, retornos agendados e vencidos, e quantos produtos
têm preço definido.

**Contatos hoje** conta as lojas cuja data de contato é hoje, e a **meta
do dia** é de 10 a 15 contatos. Se o número de hoje parecer errado,
confira se a data de contato foi preenchida ao editar a loja depois de
chamar.

## Aba Prospecção

É a lista das lojas. Você pode buscar pelo nome (e por categoria, telefone,
Instagram...) e filtrar por tipo (WhatsApp ou DM), categoria, situação e
responsável.

- **Chamar a loja**: o botão de contato abre o WhatsApp já com a mensagem
  pronta ("Posso te enviar um orçamento sem compromisso?") ou a conversa do
  Instagram. Em loja de Instagram e em loja que só tem link curto de
  WhatsApp, aparece também o botão **Copiar mensagem**, porque nesses casos
  o texto não vai preenchido sozinho: copie, cole na conversa e envie.
- **Depois de chamar**: edite a loja e atualize a situação (ex.: "Mensagem
  enviada"), o responsável, a data do contato e, se combinou de voltar
  depois, a data de retorno. É isso que alimenta o Resumo.
- **Nova loja**: botão "Nova loja". Só o nome é obrigatório; o resto pode
  preencher aos poucos. Se a loja só tiver link curto de WhatsApp (aquele
  `wa.me/message/...`), cole no campo **Link de contato**.
- **Editar ou excluir**: dentro da loja. Excluir é definitivo — a loja some
  da lista, da busca e do resumo, e não volta sozinha.

Situações possíveis: Não contatado, Mensagem enviada, Respondeu, Pediu
orçamento, Fechou pedido e Sem interesse.

## Aba Produtos

Lista de produtos e fornecedores. Em cada produto você informa o **custo**
e a **margem** que quer ganhar sobre o preço de venda; o site calcula o
preço de venda e o lucro sozinho.

- Exemplo: custo de R$ 60,00 com margem de 40% vira preço de venda de
  R$ 100,00 e lucro de R$ 40,00. (Margem sobre a venda não é "custo mais
  40%": é a parte do preço final que é lucro.)
- Campo de custo ou margem **vazio** significa "preço ainda não definido" e
  aparece como "—". Nunca aparece como R$ 0,00, para não confundir com
  preço já fechado.
- Guarde também fornecedor, contato, prazo e observações no próprio
  produto, para não depender da planilha.

## Entrar, sair e segurança da conta

- A entrada fica salva no aparelho por **30 dias**. Em aparelho emprestado,
  use o botão **Sair** ao terminar.
- **5 senhas erradas em 15 minutos** bloqueiam novas tentativas por 15
  minutos, para proteger a conta. Se bloquear, espere e tente com calma —
  confira com o botão Mostrar se está digitando a senha certa.
- Perdeu o celular ou desconfia que alguém entrou? A administradora pode
  **desconectar os aparelhos** de qualquer usuário na aba Usuários, e o
  acesso cai na hora em todos eles.
- Nunca compartilhe sua senha. O parceiro tem a dele, criada pelo convite.

## Problemas comuns

- **"Campo senha: deve ter pelo menos 8 caracteres"** — a senha digitada
  ficou curta. A dica embaixo do campo conta os caracteres enquanto você
  digita.
- **Código de convite recusado** — ele pode ter expirado (7 dias), já ter
  sido usado ou ter sido substituído por um convite novo. Peça um código
  novo à administradora.
- **Botão da loja abriu sem mensagem** — em loja de Instagram ou de link
  curto isso é esperado: use o **Copiar mensagem** e cole na conversa.
- **Preço do produto aparece "—"** — falta preencher custo ou margem.
- **A tela não atualizou depois de uma mudança no site** — feche e abra a
  aba; se continuar, avise quem cuida do site dizendo o que aparece na sua
  tela (print ajuda).
