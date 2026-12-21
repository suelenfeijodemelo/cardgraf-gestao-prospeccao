# Arquitetura — Site de gestão CardGraf SG

Como o sistema é montado, por que cada peça existe e onde mexer sem quebrar
as regras de [REGRAS.md](REGRAS.md). Visão de portfólio no
[../README.md](../README.md); regras para agentes em
[../AGENTS.md](../AGENTS.md).

## Visão geral

```
┌──────────────────────────── Cloudflare (plano gratuito) ───────────────────────────┐
│                                                                                     │
│  Navegador ── GET / , /app.js , /estilo.css ──► Assets estáticos (public/) na borda │
│            ── /api/* ─────────────────────────► Worker (src/index.ts)               │
│                                                      │                              │
│                                                      ▼                              │
│                                                 D1 (SQLite)                         │
│                                            binding DB, banco próprio                │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

- A tela é estática e servida na borda; **só `/api/*` executa o Worker**
  (`run_worker_first` no `wrangler.toml`). Isso economiza invocações e CPU
  da cota gratuita e faz a tela abrir rápido no celular.
- `not_found_handling = "single-page-application"` devolve o `index.html`
  para rota desconhecida fora da API.
- `public/_headers` aplica `nosniff`, `Referrer-Policy: same-origin`,
  `X-Frame-Options: DENY` e `no-cache` na tela (atualização aparece sem a
  usuária limpar cache); a logo tem cache de um dia.
- O Worker é **stateless**: sessão, convite, rate limit e flags do seed
  vivem no D1. Instância nova do Worker não perde nada.

## Camadas do backend

Fluxo das camadas:

```
rotas ──► services ──► repositories ──► Db (D1 / node:sqlite)
  │           │              │
  └─ DTOs ────┴── domain ────┘   (regras puras, sem banco e sem rede)
```

| Camada | Responsabilidade | Hoje |
|---|---|---|
| Entrada | Recebe a requisição, separa `/api/*` dos assets, monta o app uma vez por instância | `src/index.ts` |
| Rotas | Só HTTP: método + caminho, corpo JSON, envelope `{ data }` / `{ erro }`, status | `src/rotas/` |
| Services | Casos de uso: autenticação, convite, usuários, resumo, CRUD de lojas/produtos; orquestra domain + repositories | `src/services/` |
| Repositories | Todo o SQL, parametrizado, atrás da interface `Db` | `src/repositories/` |
| Domain | Regras puras: validação nomeando o campo, margem, data em `America/Recife`, listas fechadas (situação, responsável, tipo) | `src/domain/` |
| Auth | PBKDF2, token aleatório, hash de token, cookie de sessão | `src/auth.ts` |
| Seed | Normaliza a planilha (dois formatos) e aplica uma única vez | `src/seed.ts` |
| DTOs | Entrada validada (`LojaEntrada`, `ProdutoEntrada`, credenciais) e saída explícita (`Loja`, `Produto`, `Usuario`), sem vazar linha crua do banco nem `senha_hash` | tipos em `src/domain/`, conversão linha→DTO nas rotas |

Regras das camadas:

- Rota não tem regra de negócio nem SQL; service não conhece `Request`/
  `Response`; repository não valida regra de negócio; domain não importa
  banco nem rede.
- Toda entrada passa por validação do domain antes de virar SQL. Erro de
  validação vira `400 { erro: { codigo: 'validacao', mensagem, campo } }`
  com a mensagem nomeando o campo em português.
- Dinheiro em centavos e margem em pontos-base atravessam todas as camadas
  como inteiros; preço de venda e lucro são calculados no servidor na
  montagem do DTO de produto, nunca gravados nem aceitos da tela.

## Fluxo de uma requisição

1. `src/index.ts` recebe; fora de `/api/*`, devolve o asset estático.
2. Na primeira chamada da instância, `preparar()` garante o schema
   (`garantirSchema`, idempotente) e aplica o seed se a flag ainda não
   existe. Falha aqui limpa a promessa para a próxima requisição tentar de
   novo, em vez de envenenar a instância.
3. O roteador casa método + caminho (barra final é ignorada), exige sessão
   ou papel quando a rota pede (`401 nao_autenticado`, `403 sem_permissao`)
   e chama o caso de uso.
4. Resposta sempre no envelope: sucesso `{ data }`, erro
   `{ erro: { codigo, mensagem, campo? } }`. Erro inesperado vira
   `500 erro_interno` com mensagem genérica para a tela e detalhe só no log
   do Worker (`console.error`), sem vazar interno.

Autenticação no fluxo: o cookie `cg_sessao` traz o token; o servidor busca
o **hash** do token em `sessoes` (não revogada e não expirada) e junta com
`usuarios`. Senha nunca trafega de volta nem fica guardada em texto.

## Banco de dados

D1 (SQLite) próprio por ambiente. Tabelas:

| Tabela | Papel | Pontos de atenção |
|---|---|---|
| `config` | Chave/valor das flags do seed (`seed_aplicado_v1`, `seed_link_contato_v1`) | É o que garante "seed uma única vez" |
| `usuarios` | Nome, usuário único (`COLLATE NOCASE`), `senha_hash`, papel `admin`/`parceiro` | Sem senha em texto; usuário não diferencia maiúsculas |
| `sessoes` | Hash do token, expiração (30 dias), `revogada_em` | Revogar = marcar ou apagar; token puro nunca grava |
| `convites` | Nome/usuário convidados, hash do código, expiração (7 dias), `usado_em` | Uso único por `UPDATE` condicional |
| `tentativas_login` | Falhas por usuário + IP | Rate limit: 5 falhas/15 min bloqueia |
| `lojas` | Prospecção: `chave_origem` única, contato, tipo, situação, responsável, datas | Índices em tipo, situação, categoria, responsável |
| `produtos` | Custo em centavos, margem em bps, fornecedor, prazo | Preço/lucro não são colunas: são calculados |

### Schema espelhado e migrations

O schema existe em dois lugares que **mudam juntos**:

- `SCHEMA_SQL` em `src/db.ts`, garantido de forma idempotente
  (`CREATE TABLE IF NOT EXISTS` + `ALTER` tolerante para coluna nova) na
  primeira chamada de cada instância — a subida não depende de rodar
  migration na mão;
- `migrations/*.sql`, o registro versionado para aplicar pelo Wrangler
  (`0001_inicial`, `0002_link_contato_lojas`).

Há teste conferindo que a migration inicial espelha as tabelas do schema
embutido. **Migration aplicada não se edita**: cria-se a próxima, espelha em
`src/db.ts` e, se a coluna nova precisa de preenchimento em banco já
semeado, o preenchimento é uma passada única com flag própria (foi assim
com `link_contato`), nunca sobrescrevendo edição feita no site.

### Interface `Db`: mesmo SQL em produção e em teste

`src/db.ts` define uma interface pequena (`run`, `get`, `all`, `batch`) com
dois adaptadores: D1 em produção/dev e `node:sqlite` em memória nos testes
(`tests/ajuda.ts`). Sem ORM: o SQL é o mesmo nos dois, então teste verde
significa SQL válido de verdade, não mock comportado. `batch` é
transacional nos dois lados (usado no seed, na exclusão de usuário e no
convite).

## Seed

`src/seed.ts` normaliza dois formatos para o mesmo formato interno:

1. **Contrato**: `{ lojas: [...], produtos: [...] }` com os campos da API;
2. **Extração bruta da planilha**: `{ prospeccao: [...], produtos: [...] }`
   com nomes de coluna da planilha — custo em reais vira centavos, margem
   como fração (0,4) ou percentual (40) vira pontos-base, telefone e
   Instagram são extraídos do link do botão quando faltam, e loja de
   WhatsApp sem telefone utilizável guarda o link curto em `link_contato`.

Aplicação: `INSERT OR IGNORE` por `chaveOrigem`, em lotes de 25 (limite de
variáveis do D1), uma única vez por flag em `config`. Seed vazio não grava
a flag, para o seed real ainda poder entrar numa subida seguinte. O arquivo
real fica fora do Git e é embutido no deploy; o de exemplo, fictício, está
em `seed-exemplo.json`.

## Frontend

`public/` em HTML/CSS/JS puro, sem framework e sem build: abas Resumo,
Prospecção, Produtos e Usuários (esta só para a administradora), formulários
em modal e botão de contato por loja. Pontos que já custaram erro e viraram
regra:

- **Ler o `FormData` antes de desabilitar os campos** do formulário — campo
  desabilitado não entra no `FormData` e o envio vai vazio (ver
  [ERROS-E-CORRECOES.md](ERROS-E-CORRECOES.md)).
- Campo ausente nunca vira o texto `"null"` no corpo enviado.
- Preço indefinido mostra "—", nunca `R$ 0,00`; margem vazia salva como
  vazia (`null`), não como 0%.
- Senha nova tem contador de caracteres ao vivo e botão Mostrar/Ocultar;
  senha curta ou confirmação diferente é barrada na tela, sem chamar o
  servidor.

## Decisões e trade-offs

- **Sem framework de backend**: 21 rotas, envelope único, zero dependência
  de runtime. Em troca, roteamento e conversão são código próprio — pequeno
  e testado.
- **Schema garantido pelo Worker**: subida simples e banco antigo ganha
  coluna nova sozinho; em troca, disciplina de espelhar migrations (com
  teste de espelho).
- **Seed embutido no deploy**: a base inicial entra sem tela de importação;
  em troca, os telefones vão dentro do código do Worker (não públicos, mas
  acoplados ao deploy) e trocar a base exige republicar com o arquivo
  local.
- **PBKDF2 com 100 mil iterações**: mesmo padrão do Sistema de Pedidos; o
  login é a rota mais pesada no teto de CPU do plano gratuito. Iterações
  registradas no hash permitem ajustar sem invalidar senhas.
- **Papéis e responsáveis em lista fechada**: simples para duas pessoas;
  equipe maior pediria papéis dinâmicos e responsável vindo de `usuarios`.
- **Custo zero como restrição de arquitetura**: nada de serviço pago,
  fila, cache externo ou dependência nova sem decisão da dona com custo
  total na mesa.
