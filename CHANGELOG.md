# Changelog — Site de gestão CardGraf SG

## Diagrama ER do banco — 21/12/2026

- Novo `docs/BANCO-DE-DADOS.md` com diagrama Mermaid das 7 tabelas do
  D1/SQLite (conferido nas migrations `0001`–`0002`), imagem em
  `docs/diagramas/banco-de-dados-er.png` e o papel de cada tabela em
  linguagem simples. Marcado o que é FK real (`sessoes.usuario_id` e
  `convites.criado_por → usuarios`) e o que é referência lógica
  (`tentativas_login.usuario` e `lojas.responsavel` em texto).
  Linkado do `docs/MANUAL.md` e do README. Sem dados reais, sem
  mudança de código.

## Documentação profissional — 21/12/2026

- Documentação no padrão do Sistema de Pedidos e da automação WhatsApp,
  preparando repositório separado no GitHub (nada publicado ainda):
  `AGENTS.md` com as regras para agentes de código, README de portfólio
  detalhado (problema, funcionalidades, tecnologias e porquês, arquitetura,
  API, banco/migrations, segurança, testes, trade-offs e limitações) e
  pasta `docs/` com índice (`MANUAL.md`), `GUIA-USO.md` sem termos
  técnicos, `INSTALACAO.md` local e produção, `ARQUITETURA.md`,
  `REGRAS.md`, `OPERACAO.md`, `TESTES.md` e `ERROS-E-CORRECOES.md` com os
  erros reais (formulário que enviava campos vazios, abas removidas da
  planilha como decisão, seed real fora do repo, loja só com link curto e
  preço indefinido como R$ 0,00).
- Coleção do Postman em `docs/postman/` (21 rotas: autenticação, usuários/
  convite, resumo, lojas e produtos) com ambientes local/dev sem segredos e
  só dados fictícios.
- Sanitização para o repositório público: criado `wrangler.example.toml`
  com placeholder no `database_id` (o `wrangler.toml` real, com o id do
  ambiente de teste, fica fora do repo público e continua valendo para o
  deploy dev); nenhum telefone real de loja nem segredo na documentação;
  seed real citado só como arquivo fora do Git, sem dados.
- `MANUAL.md` da raiz virou ponteiro para `docs/MANUAL.md`. Nenhuma mudança
  de código, tela ou teste nesta rodada.

## Correção do primeiro acesso — 16/12/2026

- Corrigido o erro que impedia criar a administradora (e também afetava
  login e convite): a tela travava os campos do formulário antes de ler
  os valores, e campo desabilitado não entra no `FormData` — nome,
  usuário e senha chegavam vazios ao servidor, que recusava com "Campo
  senha: deve ter pelo menos 8 caracteres" mesmo com senha longa
  digitada. Agora os campos são lidos antes de travar, e campo ausente
  nunca vira o texto "null".
- Tela de senha nova (criar administradora e aceitar convite) mostra na
  hora, sob o campo, quantos caracteres foram digitados e quantos
  faltam para o mínimo de 8; senha curta ou confirmação diferente é
  barrada na própria tela, sem enviar ao servidor.
- Botão Mostrar/Ocultar nos campos de senha para conferir o digitado;
  aviso de erro antigo some ao digitar ou tentar de novo.
- Teste de regressão reproduz a regra do navegador (campo desabilitado
  fora do `FormData`) e confere que criar administradora, login e
  convite enviam exatamente o que foi digitado.

## Publicado no ambiente de teste — 16/12/2026

- Publicado somente em `cardgraf-gestao-dev` (endereço de teste), com
  banco D1 próprio e seed das 574 lojas e 17 produtos. Endereço
  definitivo só depois do teste dela e do PUBLICAR.

- `link_contato` nas lojas (migration 0002): as 29 lojas de WhatsApp só com
  link curto `wa.me/message/...` (sem telefone) passam a ter botão, com o
  link vindo do `link_botao` do seed. Banco já semeado recebe os links uma
  única vez (flag `seed_link_contato_v1`), só onde o campo está vazio, sem
  sobrescrever edição nem ressuscitar exclusão. API expõe `link_contato`
  em listar/detalhe (`GET /api/lojas/:id`, novo)/criar/editar, validando
  URL http/https e nomeando o campo no erro.
- Tela: botão de contato usa `link_contato` quando existe (lojas de link
  curto ganham botão + "Copiar mensagem", igual DM); campo "Link de
  contato" no formulário da loja. Produto sem custo/margem mostra "—" em
  vez de "R$ 0,00" e margem vazia salva como vazia, sem inventar preço.

## 0.1.0 — 16/12/2026

- Backend novo em TypeScript (Cloudflare Worker + D1 próprio
  `cardgraf-gestao-db-dev`), sem framework: rotas `/api/*` com envelope
  `{ data }` / `{ erro: { codigo, mensagem } }` em português.
- Autenticação: criação única da administradora, login com sessão por
  cookie httpOnly (30 dias, revogável), convite do parceiro com código de
  uso único (7 dias), rate limit de login (5 falhas/15 min por usuário+IP)
  e PBKDF2-SHA256 com 100 mil iterações registradas no hash.
- Resumo com contadores da prospecção, meta do dia (10–15) e contatos de
  hoje em America/Recife.
- CRUD de lojas (busca, filtros, paginação até 100) e de produtos para
  administradora e parceiro; preço de venda e lucro calculados no servidor
  a partir de custo (centavos) e margem sobre a venda (pontos-base).
- Seed da planilha (574 lojas, 17 produtos) aplicado uma única vez na
  primeira chamada à API, idempotente por `chaveOrigem`, aceitando o
  formato do contrato e o formato bruto da planilha. Mensagens sem oferta
  de fotos.
- Testes Vitest com `node:sqlite` (mesmo SQL do D1): auth, convite,
  permissões, CRUD nos dois papéis, margem, seed idempotente e validações
  nomeando o campo.
- README e MANUAL em português.
