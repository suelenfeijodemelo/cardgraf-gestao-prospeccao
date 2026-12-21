# Instalação — Site de gestão CardGraf SG

Dois caminhos: **rodar no computador** (desenvolvimento e estudo) e
**publicar na Cloudflare** (ambiente de teste e, um dia, produção). Tudo no
plano gratuito, custo zero. Regras de publicação em [REGRAS.md](REGRAS.md)
e operação do dia a dia em [OPERACAO.md](OPERACAO.md).

## Pré-requisitos

- **Node.js 22 ou mais novo** (o projeto usa `node:sqlite` nos testes) e
  npm.
- Para publicar: conta gratuita na Cloudflare e login do Wrangler
  (`npx wrangler login`, abre o navegador).
- Nenhum outro serviço: sem banco externo, sem chave de API. Hoje o projeto
  não precisa de nenhum segredo de ambiente.

## Rodar no computador (local)

```bash
npm install
cp seed-exemplo.json seed-planilha.json
cp wrangler.example.toml wrangler.toml
npm run dev        # http://localhost:8787
```

O que cada passo faz:

1. `npm install` — instala só dependências de desenvolvimento
   (TypeScript, Vitest, Wrangler e tipos). O Worker publicado não carrega
   biblioteca de terceiro.
2. `cp seed-exemplo.json seed-planilha.json` — o código importa
   `seed-planilha.json` na entrada do Worker. O arquivo real contém
   telefones das lojas e **nunca vai para o Git**; para rodar local, a cópia
   do exemplo fictício (3 lojas e 1 produto inventados) basta. Quem tem o
   seed real coloca o arquivo verdadeiro na raiz, fora do Git.
3. `cp wrangler.example.toml wrangler.toml` — o modelo versionável tem
   placeholder no `database_id`. Para rodar só local, o placeholder não
   atrapalha: o `wrangler dev` usa um **D1 local** em `.wrangler/` (fora do
   Git). O id real só é necessário para falar com o banco remoto.
4. `npm run dev` — sobe o Worker local com a tela em `public/` e a API em
   `/api/*`. Na primeira chamada à API, o schema é garantido e o seed é
   aplicado uma única vez no D1 local, igual ao publicado.

Primeiro acesso local: abra `http://localhost:8787`, crie a administradora
(nome, usuário sem espaços, senha de 8+ caracteres) e confira o resumo com
os dados fictícios do exemplo.

### Migrations no banco local

O Worker garante o schema sozinho (idempotente), então migration manual
não é obrigatória para rodar. Para aplicar as migrations versionadas no D1
local — por exemplo, para conferir que elas sobem num banco novo:

```bash
npm run db:migrate:local
# equivale a: wrangler d1 migrations apply cardgraf-gestao-db-dev --local
```

Para recomeçar o banco local do zero (apaga os dados locais de teste,
incluindo a administradora criada): pare o `wrangler dev` e apague a pasta
`.wrangler/`. Isso não toca em nada remoto.

### Testes e conferência de tipos

```bash
npm run typecheck   # TypeScript strict, sem emitir arquivo
npm test            # Vitest: 70 testes contra SQLite real em memória
```

Detalhe em [TESTES.md](TESTES.md). Rode os dois antes de qualquer deploy.

## Publicar na Cloudflare (dev remoto e produção)

> Publicação segue o ritual: dev primeiro; produção só com o **PUBLICAR**
> da dona. Nunca aponte este projeto para recursos `cardgraf-sistema*`
> (Sistema de Pedidos) — Worker e banco são próprios.

### 1. Criar o banco D1 (uma vez por ambiente)

```bash
npx wrangler d1 create cardgraf-gestao-db-dev
```

O comando devolve um `database_id`. **Onde guardar**: cole no
`wrangler.toml` **local** (o arquivo real, fora do repositório público).
O modelo que vai para o Git é o `wrangler.example.toml`, com placeholder —
nunca commite o id real nem o `wrangler.toml` preenchido. Guarde também uma
cópia do id num lugar privado seu (gerenciador de senhas/nota privada):
sem ele, um clone novo não sabe qual banco é o do site, embora o id possa
ser recuperado com `npx wrangler d1 list` na conta.

Confira o `wrangler.toml` local antes do deploy:

- `name = "cardgraf-gestao-dev"` (ambiente de teste; produção terá nome
  próprio quando a dona autorizar);
- `main = "src/index.ts"`, assets em `./public` com
  `run_worker_first = ["/api/*"]`;
- binding `DB` com `database_name` e o `database_id` do banco criado e
  `migrations_dir = "migrations"`.

### 2. Aplicar as migrations no banco remoto

```bash
npm run db:migrate:dev
# equivale a: wrangler d1 migrations apply cardgraf-gestao-db-dev --remote
```

O Worker também garante o schema na primeira chamada, mas aplicar as
migrations deixa o banco remoto com o registro versionado do que rodou.
**Migration aplicada não se edita**: mudança nova é migration nova
(`0003_...`), espelhada em `src/db.ts` na mesma rodada.

### 3. Segredos (hoje: nenhum)

O projeto não usa segredo de ambiente: senhas, sessões e convites vivem só
como hash no D1, e não há chave de serviço externo. Se um dia precisar de
um segredo, o caminho é:

```bash
npx wrangler secret put NOME_DO_SEGREDO   # pede o valor, sem ecoar
```

Nunca coloque segredo no código, no `wrangler.toml` ou no chat. Para teste
local de um futuro segredo, use `.dev.vars` (já está no `.gitignore`).

### 4. Conferir o seed antes do deploy

O deploy embute o `seed-planilha.json` da raiz no Worker. Antes de
publicar, confirme **qual** arquivo está lá:

- ambiente real/dev da dona: o seed verdadeiro (fora do Git), para as 574
  lojas e 17 produtos entrarem na primeira chamada;
- clone de estudo/portfólio: a cópia do `seed-exemplo.json` fictício.

Seed é aplicado uma única vez por banco (flag em `config`): republicar não
sobrescreve edição feita no site nem ressuscita exclusão. Num banco que já
tem dados vivos, o conteúdo do seed embutido praticamente não importa —
mas continue não commitando o arquivo real.

### 5. Deploy

```bash
npm run typecheck && npm test
npm run deploy:dev   # wrangler deploy
```

Depois do deploy, abra o endereço `*.workers.dev` gerado:

1. crie o acesso da administradora (primeiro acesso);
2. confira o resumo (no ambiente real: 574 lojas, 280 WhatsApp, 294 DM,
   17 produtos);
3. teste no celular: login, botão de contato de uma loja de WhatsApp, de
   uma DM e de uma só com link curto, e um produto sem preço ("—").

### 6. Atualizar um ambiente já publicado

Mesmo caminho: `npm run typecheck && npm test`, backup antes se a mudança
mexe no banco (abaixo), `npm run deploy:dev`, conferência no ar e aviso do
que ainda não teve teste visual. O seed não é reaplicado.

## Backup e export do D1

Os dados vivos ficam no D1. Antes de qualquer mudança grande no banco
(migration nova, limpeza, troca de ambiente) e no ritual de publicação:

```bash
npx wrangler d1 export cardgraf-gestao-db-dev --remote \
  --output=backup-gestao-AAAA-MM-DD.sql
```

Guarde o arquivo **fora do Git**, em lugar privado (contém telefones,
hashes de senha e sessões). Nunca suba backup para o repositório, nem
compartilhe por link público. Para restaurar num banco novo, crie o D1,
aponte o `wrangler.toml` local para ele e rode
`npx wrangler d1 execute <banco> --remote --file=backup-gestao-AAAA-MM-DD.sql`
— confira o resumo e o login antes de considerar restaurado. Detalhe e
frequência em [OPERACAO.md](OPERACAO.md).

## Erros comuns

- **`Cannot find module '../seed-planilha.json'`** (ou erro parecido ao
  subir/deployar): falta o arquivo na raiz. Copie o exemplo
  (`cp seed-exemplo.json seed-planilha.json`) ou coloque o seed real fora
  do Git. O typecheck passa sem ele por causa de `src/seed-planilha.d.ts`,
  mas o deploy exige o arquivo.
- **Login recusando senha longa como "curta"**: foi o erro histórico do
  formulário que desabilitava os campos antes de ler o `FormData` —
  corrigido e com teste de regressão (ver
  [ERROS-E-CORRECOES.md](ERROS-E-CORRECOES.md)). Se voltar, não insista
  tentando: é bug de tela, não da senha.
- **`database_id` placeholder no deploy remoto**: você copiou o
  `wrangler.example.toml` e não preencheu o id do seu D1 no
  `wrangler.toml` local. Rode `npx wrangler d1 list` para recuperar.
- **Resumo zerado no ambiente novo**: o seed entra na primeira chamada à
  API; abra o site (a tela chama a API) e recarregue. Se continuar zerado,
  confira se o `seed-planilha.json` embutido no deploy não era o exemplo
  fictício ou um arquivo vazio — seed vazio não grava a flag, então um
  deploy seguinte com o arquivo certo ainda entra.
- **Administradora já existe e senha esquecida**: não há recuperação pela
  tela nesta versão. O caminho é mexer direto no banco (apagar o usuário
  com `wrangler d1 execute` faz o formulário de criação voltar, mas apaga
  também as sessões dele) — só com a dona ciente e backup antes.
- **Teste falhando com erro de `node:sqlite`**: Node antigo. Atualize para
  Node 22+.
- **Porta 8787 ocupada no `wrangler dev`**: outro processo local usando a
  porta; pare o outro ou suba com `npx wrangler dev --port 8788`.
