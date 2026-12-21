# Site de gestão CardGraf SG

Site interno de gestão da **CardGraf SG** (gráfica online de Recife-PE):
resumo do dia, prospecção de lojas e produtos/fornecedores, com login para
duas pessoas. Roda na Cloudflare (plano gratuito, **custo zero**): um Worker
com a API em TypeScript, a tela estática servida na borda e um banco D1
próprio.

É um projeto **separado** do Sistema de Pedidos CardGraf e da automação de
WhatsApp — Worker, banco e repositório próprios, sem compartilhar dados com
eles. Nasceu para substituir a planilha de prospecção sem perder o que ela
tinha, e serve também como material de estudo e portfólio: cada decisão
abaixo tem o porquê registrado.

> Estado atual: publicado apenas no ambiente de teste
> (`cardgraf-gestao-dev`, endereço `*.workers.dev`). O endereço definitivo
> só entra depois do teste da dona e do **PUBLICAR** dela.

## O problema

A prospecção da CardGraf vivia numa planilha: **574 lojas** de Recife e
região (280 com WhatsApp, 294 só por DM do Instagram), cada uma com
categoria, mensagem pronta, situação do contato, responsável e data de
retorno — mais **17 produtos** com custo, margem e fornecedor. Planilha no
celular é ruim de filtrar, fácil de bagunçar e não tem login: qualquer
pessoa com o link vê os telefones.

O site resolve isso com o menor custo possível (zero):

- a mesma informação da planilha, numa tela feita para celular e computador;
- botão de contato que abre o WhatsApp já com a mensagem pronta, ou a DM do
  Instagram;
- login individual para a administradora e para um parceiro convidado;
- preço de venda calculado no servidor a partir de custo e margem, sem
  fórmula quebrada de planilha.

O escopo é exatamente o que ficou na planilha — resumo, prospecção e
produtos/fornecedores. Abas removidas dela (tarefas, pesquisa de
petisqueiras) foram decisão da dona e não voltam sem ela pedir.

## Funcionalidades

### Resumo

Contadores da prospecção (total, WhatsApp × DM, por situação, não
contatadas, com responsável, retornos agendados e vencidos), **contatos de
hoje** no fuso `America/Recife`, meta do dia de **10 a 15 contatos** e
contadores de produtos (total e com preço definido).

### Prospecção de lojas

- Lista com busca (nome, categoria, detalhe, telefone, link, Instagram,
  observações), filtros por tipo (WhatsApp/DM), categoria, situação e
  responsável, e paginação (padrão 50, teto 100 por página).
- Situações do funil: `Não contatado`, `Mensagem enviada`, `Respondeu`,
  `Pediu orçamento`, `Fechou pedido`, `Sem interesse`.
- Botão de contato inteligente:
  - loja com `link_contato` (ex.: link curto `wa.me/message/...` de quem
    não tem telefone utilizável) abre o link direto + "Copiar mensagem";
  - WhatsApp com telefone monta `wa.me/<telefone>` com a mensagem
    pré-preenchida;
  - DM abre o Instagram (`ig.me`) + "Copiar mensagem", porque DM não
    pré-preenche texto.
  - Nenhuma loja fica sem botão, mesmo sem telefone/Instagram/link.
- Cadastro e edição completos (categoria, origem, detalhe, telefone, link
  de contato, Instagram, mensagem, situação, datas de contato e retorno,
  observações, responsável). As mensagens de prospecção terminam com
  "Posso te enviar um orçamento sem compromisso?" — sem oferta de fotos.
- Criar, editar e excluir valem para os dois papéis.

### Produtos e fornecedores

Cadastro com categoria, descrição, quantidade/lote, fornecedor e contato,
prazo e observações. O preço é calculado **no servidor**:

- dinheiro em **centavos** (inteiro), margem sobre a venda em
  **pontos-base** (`margemBps`: 4000 = 40%, teto 9900);
- `venda = round(custo / (1 − margem))`, `lucro = venda − custo`
  (ex.: custo 6000 e margem 4000 → venda 10000, lucro 4000);
- sem custo ou sem margem, venda e lucro são `null` e a tela mostra "—":
  preço indefinido nunca aparece como `R$ 0,00` fingindo estar definido.
  Custo zero digitado conta como "não informado".

### Papéis, login e convite

- **Administradora**: criada no primeiro acesso (formulário que some para
  sempre depois; sem senha padrão). Gerencia usuários: gera convite,
  desconecta aparelhos (revoga sessões) e exclui usuários.
- **Parceiro**: entra por **código de convite** gerado pela administradora
  (uso único, 7 dias, mostrado uma única vez; convite novo invalida o
  anterior do mesmo usuário) e cria a própria senha. Tem o mesmo poder
  sobre lojas e produtos; não vê a aba Usuários.
- Senha mínima de 8 caracteres, com contador ao vivo sob o campo e botão
  Mostrar/Ocultar. Login bloqueia após 5 falhas em 15 minutos
  (usuário + IP). Sessão de 30 dias por aparelho, revogável.

## Tecnologias e porquês

| Tecnologia | Por quê |
|---|---|
| **Cloudflare Workers** | Roda a API na borda, sem servidor para manter, no plano gratuito. Para duas pessoas, a cota gratuita sobra. |
| **Cloudflare D1 (SQLite)** | Banco relacional gerenciado, também no plano gratuito, com o mesmo SQL do SQLite local — o que permite testar com `node:sqlite` sem mock de banco. |
| **TypeScript** (strict) | Contrato da API tipado de ponta a ponta; erro de campo aparece no editor, não no celular da dona. |
| **Assets estáticos na borda** (`public/`) | A tela (HTML/CSS/JS puro, sem framework e sem build) é servida direto pela Cloudflare; só `/api/*` passa pelo Worker (`run_worker_first`), economizando invocações e CPU da cota gratuita. |
| **Sem framework de backend** | 21 rotas não justificam framework; roteador próprio pequeno, envelope de resposta único e zero dependência de runtime. Menos superfície, custo zero, mais aprendizado. |
| **Vitest + `node:sqlite`** | Testes rápidos contra SQLite real em memória, executando o mesmo SQL do D1 — sem subir rede nem emulador. |
| **Wrangler** | CLI oficial: `wrangler dev` local com D1 local, migrations, deploy e export do banco. |
| **WebCrypto (PBKDF2)** | Hash de senha com a criptografia nativa do Worker, sem biblioteca externa. |

Dependências são só de desenvolvimento (`typescript`, `vitest`, `wrangler`,
tipos). O Worker publicado não carrega biblioteca de terceiro.

## Arquitetura

```
Navegador (celular/computador)
   │  tela estática (public/) ── servida como asset na borda
   │  /api/* ────────────────── passa pelo Worker
   ▼
src/index.ts     entrada do Worker (só /api/*; resto vai para os assets)
src/rotas/       controllers finos: auth, usuários, resumo, lojas, produtos
src/services/    casos de uso · src/repositories/ todo o SQL (D1)
src/domain/      regras puras · src/dto/ validação · src/http/ erros/envelope
src/auth.ts      PBKDF2, sessão por cookie, token de convite
src/db.ts        interface Db + adaptador D1 + schema (SCHEMA_SQL)
src/seed.ts      importação inicial da planilha (uma única vez)
migrations/      migrations do D1 (espelham o schema de src/db.ts)
public/          tela: index.html, app.js, estilo.css, logo.jpg, _headers
tests/           Vitest com node:sqlite (mesmo SQL do D1)
seed-exemplo.json  seed fictício pequeno, para teste local
```

O backend é organizado em camadas
**rotas → services → repositories → domain**, com **DTOs** validados na
borda: rota só cuida de HTTP, service orquestra o caso de uso, repository
concentra o SQL atrás da interface `Db`, e o domain guarda as regras puras.
Detalhe, fluxo de uma requisição e decisões em
[docs/ARQUITETURA.md](docs/ARQUITETURA.md).

### Seed: a planilha entra uma única vez

O seed real (lojas e produtos da planilha, com telefones) fica **fora do
Git** e é embutido no deploy a partir de um arquivo local. Na primeira
chamada à API, o Worker garante o schema e aplica o seed **uma única vez**
(flag `seed_aplicado_v1` na tabela `config`), com `INSERT OR IGNORE` por
`chaveOrigem`, em lotes de 25. Consequências garantidas por teste:

- edição feita no site nunca é sobrescrita pelo seed;
- loja apagada no site nunca ressuscita em republicação;
- banco semeado antes de existir `link_contato` ganha os links curtos uma
  única vez (flag `seed_link_contato_v1`), preenchendo só onde está vazio.

O seed aceita dois formatos: o contrato `{ lojas, produtos }` (campos da
API) e a extração bruta da planilha `{ prospeccao, produtos }` (colunas da
planilha; custo em reais e margem como fração/percentual são convertidos
para centavos/pontos-base; telefone e Instagram são extraídos dos links de
botão quando faltam).

## API

Sucesso: `{ data: ... }`. Erro:
`{ erro: { codigo, mensagem, campo? } }`, com mensagem em português
nomeando o campo quando é validação (ex.: `Campo senha: deve ter pelo
menos 8 caracteres.`). Autenticação por cookie de sessão `cg_sessao`
(httpOnly); não há token para colar em header.

| Rota | Quem | Descrição |
|---|---|---|
| `GET /api/saude` | público | `{ ok: true }` |
| `GET /api/auth/status` | público | `precisaCriarAdmin` + usuário da sessão |
| `POST /api/auth/criar-admin` | público, 1x | cria a administradora e entra (201) |
| `POST /api/auth/login` | público | entra e cria sessão |
| `POST /api/auth/sair` | logado | revoga a sessão atual |
| `GET /api/auth/eu` | logado | usuário da sessão |
| `POST /api/auth/aceitar-convite` | convidado | cria o parceiro e entra (201) |
| `GET /api/usuarios` | administradora | lista usuários |
| `POST /api/usuarios/convite` | administradora | gera código (7 dias, uso único, 201) |
| `DELETE /api/usuarios/:id` | administradora | exclui e revoga sessões |
| `POST /api/usuarios/:id/revogar-sessoes` | administradora | desconecta aparelhos |
| `GET /api/resumo` | logado | contadores + meta do dia (10–15) |
| `GET /api/lojas` | logado | busca, filtros, paginação (máx. 100) |
| `POST /api/lojas` | logado | cria loja (201) |
| `GET /api/lojas/:id` | logado | detalhe da loja |
| `PUT /api/lojas/:id` | logado | edita (aceita parcial: omitido mantém) |
| `DELETE /api/lojas/:id` | logado | exclui |
| `GET /api/produtos` | logado | lista com busca; preço calculado no servidor |
| `POST /api/produtos` | logado | cria produto (201) |
| `PUT /api/produtos/:id` | logado | edita (aceita parcial) |
| `DELETE /api/produtos/:id` | logado | exclui |

Coleção pronta para importar no Postman (com ambientes local/dev, sem
segredos) em [docs/postman/](docs/postman/).

## Banco de dados e migrations

D1 próprio (`cardgraf-gestao-db-dev` no ambiente de teste), 7 tabelas:
`config` (flags do seed), `usuarios`, `sessoes`, `convites`,
`tentativas_login`, `lojas` e `produtos`, com índices nos filtros da
prospecção (tipo, situação, categoria, responsável).

- `migrations/0001_inicial.sql` — schema inicial.
- `migrations/0002_link_contato_lojas.sql` — coluna `link_contato` nas
  lojas (link curto de WhatsApp sem telefone).

O schema vive espelhado em `src/db.ts` e é garantido de forma idempotente
na primeira chamada de cada instância do Worker; as migrations são o
registro versionado da mudança para quem aplica pelo Wrangler num banco
novo. **Migration aplicada não se edita** — cria-se a próxima. Detalhe em
[docs/ARQUITETURA.md](docs/ARQUITETURA.md) e
[docs/INSTALACAO.md](docs/INSTALACAO.md).

## Segurança

- **Senha**: PBKDF2-SHA256 via WebCrypto, 100 mil iterações registradas no
  próprio hash (`pbkdf2$iter$salt$hash`), salt aleatório de 16 bytes e
  comparação em tempo constante. Sem senha padrão em lugar nenhum. Usuário
  inexistente verifica contra hash fictício, para a demora não revelar se
  o usuário existe.
- **Sessão**: token aleatório de 32 bytes; no banco fica só o hash SHA-256.
  Cookie `HttpOnly; SameSite=Lax; Secure; Path=/`, 30 dias, revogável por
  aparelho (sair) ou todos de uma vez (administradora).
- **Convite**: código aleatório forte, só o hash no banco, 7 dias, uso
  único garantido por `UPDATE` condicional (duas chamadas simultâneas não
  criam dois parceiros).
- **Rate limit de login**: 5 falhas em 15 minutos (usuário + IP) bloqueiam
  novas tentativas por 15 minutos; sucesso limpa o contador.
- **Validação na borda**: todo corpo é validado no domain, com erro
  nomeando o campo; `link_contato` só aceita URL `http`/`https` válida ou
  vazio (nada de `javascript:` no botão). SQL sempre parametrizado.
- **Cabeçalhos** (`public/_headers`): `nosniff`, `Referrer-Policy:
  same-origin`, `X-Frame-Options: DENY` e `no-cache` na tela (atualização
  aparece sem limpar cache).
- **Dados reais fora do Git**: seed com telefones, `.dev.vars`, `.env` e
  backups estão no `.gitignore`. O `database_id` real fica só no
  `wrangler.toml` local; o modelo versionável é
  [wrangler.example.toml](wrangler.example.toml). Hoje o projeto não usa
  nenhum segredo de ambiente — se um dia precisar, vai por
  `wrangler secret put`, nunca no código.
- A administradora não exclui a si mesma nem a última administradora.

## Testes

70 testes em Vitest, rodando contra SQLite real em memória
(`node:sqlite`) com o mesmo SQL do D1, chamando o handler do Worker direto
(sem rede):

- `tests/auth.test.ts` — criar administradora uma única vez, login, rate
  limit, convite (uso único, expirado), permissões dos papéis, revogação;
- `tests/lojas-produtos.test.ts` — resumo, busca/filtros/paginação, CRUD
  nos dois papéis, `link_contato`, margem, validações nomeando o campo;
- `tests/seed-dominio.test.ts` — seed idempotente, formato bruto da
  planilha, preenchimento único do `link_contato`, schema em banco antigo,
  espelho migration × schema;
- `tests/frontend.test.ts` — botão de contato, preço indefinido como "—"
  e a regressão do formulário que enviava campos vazios.

```bash
npm run typecheck   # TypeScript strict
npm test            # Vitest
```

Estratégia, o que cada arquivo cobre e o que **não** está coberto em
[docs/TESTES.md](docs/TESTES.md).

## Instalação e operação

Resumo (passo a passo completo em [docs/INSTALACAO.md](docs/INSTALACAO.md)):

```bash
npm install
cp seed-exemplo.json seed-planilha.json   # dados fictícios p/ teste local
cp wrangler.example.toml wrangler.toml    # e preencha o database_id
npm run dev                               # http://localhost:8787 (D1 local)
```

Produção/dev remoto: criar o D1, aplicar migrations, `npm run deploy:dev`,
criar a administradora no primeiro acesso e conferir o resumo. Backup,
ritual de publicação (backup antes, testes verdes, PUBLICAR da dona) e
cuidados do dia a dia em [docs/OPERACAO.md](docs/OPERACAO.md). Guia de uso
sem termos técnicos em [docs/GUIA-USO.md](docs/GUIA-USO.md).

## Trade-offs e limitações honestas

- **Seed embutido no deploy**: os telefones vão dentro do código do Worker
  publicado. Não ficam públicos (só quem tem login lê pela API e o código
  do Worker não é baixável), mas é um acoplamento: trocar a base inicial
  exige novo deploy com o arquivo local. Alternativa futura: importar via
  rota administrativa autenticada.
- **Schema garantido pelo Worker + migrations espelhadas**: simplifica a
  primeira subida (não precisa rodar migration na mão), mas exige disciplina
  de manter os dois espelhos iguais — há teste conferindo o espelho.
- **Sem "esqueci minha senha"**: recuperação hoje exige mexer direto no
  banco. Aceitável para duas pessoas; é a limitação mais visível.
- **PBKDF2 com 100 mil iterações no plano gratuito**: o login é a rota mais
  pesada e o teto de CPU por invocação é baixo. As iterações ficam
  registradas no hash, então dá para reduzir sem invalidar senhas.
- **Dois papéis fixos e responsável em lista fechada** (`Suelen`/`Parceiro`):
  simples e suficiente hoje; uma equipe maior pediria papéis e responsáveis
  dinâmicos.
- **Sem framework e sem build no frontend**: menos dependência e deploy
  simples, em troca de mais código manual de tela (`public/app.js`).
- **Cotas do plano gratuito**: requisições e CPU têm teto na conta toda.
  Para duas pessoas sobra folga; uso público ou automação em cima da API
  pediria reavaliar.
- **Testes não cobrem o navegador de verdade**: o frontend é testado com
  DOM simulado; fluxo visual no aparelho continua precisando de conferência
  humana a cada entrega de tela.

## Estudo e reaproveitamento

Este projeto é material de estudo da dona (formação como analista/
engenheira de sistemas) e foi feito para ser reaproveitado: o padrão
Worker + D1 + tela estática na borda, a interface `Db` que roda igual em
produção e em teste, o seed idempotente com flag, a autenticação sem
biblioteca (PBKDF2 + sessão revogável + convite de uso único) e o envelope
de erro em português nomeando o campo servem de base para outros sistemas
internos de custo zero. Para reaproveitar: clone, copie
`wrangler.example.toml`, use `seed-exemplo.json` como ponto de partida e
troque domain/rotas pelo seu caso — as regras de trabalho estão em
[AGENTS.md](AGENTS.md) e [docs/REGRAS.md](docs/REGRAS.md), e os erros reais
(e o que eles ensinaram) em
[docs/ERROS-E-CORRECOES.md](docs/ERROS-E-CORRECOES.md).

## Documentação

Índice completo em [docs/MANUAL.md](docs/MANUAL.md):

- [docs/GUIA-USO.md](docs/GUIA-USO.md) — uso no dia a dia, sem termos técnicos
- [docs/INSTALACAO.md](docs/INSTALACAO.md) — local e produção, passo a passo
- [docs/ARQUITETURA.md](docs/ARQUITETURA.md) — camadas, fluxo, banco, decisões
- [docs/BANCO-DE-DADOS.md](docs/BANCO-DE-DADOS.md) — diagrama ER das tabelas (Mermaid + imagem)
- [docs/REGRAS.md](docs/REGRAS.md) — regras de negócio e de trabalho
- [docs/OPERACAO.md](docs/OPERACAO.md) — backup, publicação, incidentes
- [docs/TESTES.md](docs/TESTES.md) — estratégia e cobertura
- [docs/ERROS-E-CORRECOES.md](docs/ERROS-E-CORRECOES.md) — erros reais e lições
- [docs/postman/](docs/postman/) — coleção da API + ambientes
- [CHANGELOG.md](CHANGELOG.md) — histórico de mudanças
- [AGENTS.md](AGENTS.md) — regras para agentes de código
