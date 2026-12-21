# AGENTS.md — regras para agentes de código neste repositório

Este arquivo vale para qualquer agente de código (IA ou pessoa) que for
alterar o **site de gestão da CardGraf SG**. Ele resume as regras da dona do
projeto; o detalhe está em [docs/REGRAS.md](docs/REGRAS.md) e o contexto em
[README.md](README.md) e [docs/ARQUITETURA.md](docs/ARQUITETURA.md).
Em caso de conflito entre este arquivo e um pedido pontual, pare e pergunte —
não decida sozinho.

## O que é este projeto (e o que ele não é)

- Site interno de gestão: resumo, prospecção de lojas, produtos/fornecedores
  e usuários (administradora + parceiro por convite). Cloudflare Worker +
  D1, plano gratuito, **custo zero**.
- É um projeto **separado** do Sistema de Pedidos CardGraf e da automação de
  WhatsApp: Worker, banco e repositório próprios. Nunca aponte este código
  para recursos `cardgraf-sistema*` nem misture dados entre os projetos.
- Escopo é o que ficou na planilha de origem: resumo, prospecção e
  produtos/fornecedores. Aba/funcionalidade removida da planilha é decisão
  da dona ("somente o que tem lá"), não falta a restaurar.

## Antes de mudar qualquer coisa

1. Repita o que entendeu, mostre o plano e **espere o OK da dona**.
2. No máximo **3 itens por rodada**; faça só o pedido e avise o resto.
3. Se o pedido contradisser [docs/REGRAS.md](docs/REGRAS.md), avise antes de
   executar.
4. Descrição de comportamento atual em geral é **relato de erro**, não
   pedido: separe "hoje acontece isto" de "você quer aquilo".
5. **Custo zero**: nenhum serviço pago, plano ou dependência nova sem a dona
   decidir com custo total, limites gratuitos e renovação ditos antes.

## Arquitetura (não quebre as camadas)

Fluxo alvo, em refatoração: **rotas → services → repositories → domain**,
com **DTOs** validados na borda.

- `src/index.ts` — entrada do Worker; só `/api/*` passa pelo Worker, a tela
  em `public/` é asset estático servido na borda.
- **Rotas** (`src/rotas/`) — só
  HTTP: lê a requisição, chama o service, monta o envelope de resposta.
  Sem regra de negócio e sem SQL direto.
- **Services** — casos de uso (autenticação, convite, resumo, CRUD),
  orquestrando domain e repositories.
- **Repositories** — todo o SQL, atrás da interface `Db` (`src/db.ts`), que
  roda igual no D1 e no `node:sqlite` dos testes. Sem ORM.
- **Domain** (`src/domain/`) — regras puras, sem banco e sem rede:
  validação nomeando o campo, cálculo de preço, data em `America/Recife`.
- **DTOs** — entrada validada e saída explícita; nunca devolva linha crua do
  banco nem aceite corpo sem validar. Erro de validação nomeia o campo.
- Frontend em `public/` é HTML/CSS/JS puro, sem build. Formulário web:
  **leia o `FormData` antes de desabilitar os campos** — campo desabilitado
  não entra no `FormData` e o envio vai vazio (erro real, ver
  [docs/ERROS-E-CORRECOES.md](docs/ERROS-E-CORRECOES.md)).

Dinheiro sempre em **centavos** (inteiro), calculado no servidor. Margem
sobre a venda em pontos-base (`margemBps`: 4000 = 40%). Sem custo ou sem
margem, preço e lucro são `null` — nunca zero fingindo preço definido.

## Segredos e dados reais — fora do repositório, sempre

- **Nunca** commite: senha, chave, token, `.dev.vars`, `.env`, backup/export
  do banco, nem o **seed real** (`seed-planilha.json`, com telefones das
  lojas — já está no `.gitignore`; confira com `git status` antes de cada
  commit). Para teste local use `seed-exemplo.json` (dados fictícios).
- Segredo de produção, se um dia existir, vai por `wrangler secret put`,
  nunca no código nem no `wrangler.toml`. Hoje o projeto não precisa de
  nenhum segredo de ambiente: senhas e tokens vivem só como hash no D1.
- `wrangler.toml` local contém o `database_id` real do ambiente de teste e
  **não deve ir para o repositório público**; o modelo versionável é
  [wrangler.example.toml](wrangler.example.toml), com placeholder. Ao clonar,
  copie o exemplo e preencha o id do seu banco (ver
  [docs/INSTALACAO.md](docs/INSTALACAO.md)).
- Não invente telefone, nome de loja ou dado real em exemplo, teste ou
  documentação: use dados fictícios óbvios.
- Nunca peça nem receba senha da dona no chat; não dê exemplo de senha
  utilizável (descreva o formato).

## Banco e migrations

- **Migration aplicada não se edita**: crie a próxima (`migrations/0003_...`).
- O schema vive espelhado em `src/db.ts` (`SCHEMA_SQL`, garantido de forma
  idempotente na primeira chamada) e em `migrations/`. Mudou um, mude o
  outro na mesma rodada.
- Seed é aplicado **uma única vez** (flag em `config`), com
  `INSERT OR IGNORE` por `chaveOrigem`: edição feita no site nunca é
  sobrescrita e loja apagada nunca ressuscita. Não quebre essa garantia.
- Nunca apague banco, tabela, dados ou segredos sem a dona confirmar.
  Antes de mudança grande no banco de produção/dev remoto: export/backup
  fora do Git (ver [docs/OPERACAO.md](docs/OPERACAO.md)).

## Testes

- **Erro corrigido ganha teste de regressão** que reproduz o erro (não só o
  caminho feliz). O esperado vem das regras, não do comportamento atual:
  erro conhecido fica marcado e listado para a dona, sem ajustar o teste
  para passar.
- Rode `npm run typecheck` e `npm test` antes de entregar. Teste pela API
  não prova a tela: formulário e fluxo visual precisam de teste do jeito
  que a dona usa (foi assim que o erro do `FormData` escapou).
- Detalhe em [docs/TESTES.md](docs/TESTES.md).

## Documentação e commits

- **Docs e CHANGELOG andam junto com o código**, na mesma rodada: mudou
  comportamento, atualize README/manual afetado e registre no
  [CHANGELOG.md](CHANGELOG.md).
- **Commits por tema, em português** (`feat:`, `fix:`, `docs:`, `test:`,
  `chore:`), descrevendo o que mudou em cada parte. Antes de enviar,
  confira que nenhum segredo, seed real ou backup entrou no commit.
  **Regra permanente da Suelen (21/12/2026): sempre atualizar o
  repositório com commits e dizer cada alteração feita no código** —
  no relatório de entrega, listar cada commit com o que ele contém.
- Ao terminar, diga o que mudou, o que foi testado de verdade, o que não
  foi e o link/endereço de teste.

## Publicação

- **Dev primeiro**: trabalhe e publique só no ambiente de teste
  (`cardgraf-gestao-dev`).
- **Produção só quando a dona escrever PUBLICAR** (ou autorizar aquela
  publicação específica). Autorização de uma vez não vira permissão
  permanente.
- Ritual de publicação em [docs/INSTALACAO.md](docs/INSTALACAO.md) e
  [docs/OPERACAO.md](docs/OPERACAO.md): backup antes, typecheck + testes
  verdes, migrations listadas, conferência no ar e aviso do que ainda não
  teve teste visual dela.
