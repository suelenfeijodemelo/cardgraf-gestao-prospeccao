# Testes — Site de gestão CardGraf SG

Estratégia: testar o comportamento de verdade, com o mesmo SQL do banco
real, sem rede e sem mock de banco. **Erro corrigido ganha teste de
regressão** que reproduz o erro; o esperado vem de [REGRAS.md](REGRAS.md),
não do comportamento atual do código.

## Como rodar

```bash
npm run typecheck   # TypeScript strict (src, tests, vitest.config)
npm test            # Vitest, uma passada (vitest run)
```

Pré-requisito: Node 22+ (os testes usam `node:sqlite`). Nenhum teste chama
a rede nem precisa do seed real: os dados são fictícios, montados em
`tests/ajuda.ts` ou lidos de `seed-exemplo.json`. O único teste que olha o
seed real é condicional — roda só se o arquivo existir na máquina e confere
contagens (574 lojas, 280 WhatsApp, 294 DM, 17 produtos, sem oferta de
fotos), sem imprimir dado de loja.

## Como a suíte é montada

`tests/ajuda.ts` é a base:

- `criarDbTeste()` — SQLite real em memória (`node:sqlite`) atrás da mesma
  interface `Db` do D1, com `batch` transacional. O SQL testado é o SQL de
  produção.
- Cliente HTTP mínimo que chama o handler do Worker direto (sem subir
  servidor), guardando o cookie de sessão entre chamadas, com relógio
  injetável para testar expiração de convite e rate limit sem esperar.
- PBKDF2 com poucas iterações nos testes (rápido), exceto o teste que
  confere o padrão de produção (100 mil iterações registradas no hash).
- Seed de teste fictício pequeno (lojas de WhatsApp e DM, produto com
  custo/margem) para resumo e CRUD.

## O que cada arquivo cobre

### `tests/auth.test.ts` (12 testes)

Saúde e status inicial pedindo criar a administradora; criação uma única
vez com cookie seguro; senha curta recusada nomeando o campo; login certo/
errado e sair revogando a sessão; bloqueio após 5 falhas em 15 minutos
(usuário + IP); convite criando o parceiro uma única vez; convite expirado
recusado; parceiro sem acesso à gestão de usuários; revogar sessões
derrubando o acesso; administradora não excluindo a si mesma e exclusão do
parceiro revogando o acesso dele; rotas protegidas respondendo 401 sem
login; hash padrão PBKDF2 com 100 mil iterações.

### `tests/lojas-produtos.test.ts` (13 testes)

Resumo contando lojas, canais, situações e produtos do seed; lista com
busca, filtros, categorias e paginação com teto 100; CRUD de lojas e de
produtos nos dois papéis; loja excluída sumindo de lista, busca e resumo;
validação nomeando o campo (nome, tipo, situação, responsável, datas,
custo negativo, margem fora da faixa); `link_contato` em criar/detalhe/
lista/editar, limpar voltando a vazio e inválido recusado nomeando o
campo; margem sobre a venda (custo 6000 + 4000 bps → venda 10000, lucro
4000); custo zero virando `null` sem preço zerado; editar/excluir id
inexistente respondendo 404.

### `tests/seed-dominio.test.ts` (11 testes)

`calcularPreco` seguindo `venda = custo / (1 − margem)`; `hojeRecife` no
fuso `America/Recife` e não no do servidor; seed idempotente (rodar 2x não
duplica, não sobrescreve edição, não ressuscita exclusão); `INSERT OR
IGNORE` por `chaveOrigem` protegendo mesmo sem a flag; normalização do
formato bruto da planilha; loja só com link curto entrando com
`link_contato` nos dois formatos; exemplo fictício com loja de link curto;
preenchimento único do `link_contato` em banco já semeado sem sobrescrever
edição nem ressuscitar exclusão; `garantirSchema` adicionando a coluna em
banco antigo de forma idempotente; contagens do seed real quando presente;
migration inicial espelhando as tabelas do schema embutido.

### `tests/frontend.test.ts` (18 testes)

Tela com DOM simulado, executando o `public/app.js` de verdade:

- botão de contato: link curto ganha chamar + copiar; `link_contato` tem
  prioridade sobre o telefone; WhatsApp monta `wa.me/<telefone>` com a
  mensagem codificada; DM usa `ig.me` com copiar; nenhuma loja fica sem
  botão; link inválido é ignorado e sem esquema ganha `https://`;
  formulário da loja envia `link_contato` ao salvar;
- produto sem custo/margem mostra "—", nunca `R$ 0,00` nem `0%`; margem
  vazia salva como `null`; margem 0% explícita continua mostrando o valor
  real;
- **regressão do primeiro acesso**: criar administradora com senha de 11
  caracteres chega ao servidor exatamente como digitada (reproduz a regra
  do navegador: campo desabilitado fora do `FormData`); login e convite
  pelo mesmo caminho; senha curta barrada na tela com dica sob o campo e
  sem chamar o servidor; contador de caracteres e confirmação diferente;
  botão mostrar/ocultar alternando tipo e rótulo.

Total: **70 testes**.

## O que não está coberto (honestidade)

- **Navegador de verdade e aparelho real**: o frontend roda em DOM
  simulado. Responsividade, toque, abertura do WhatsApp/Instagram e
  comportamento do cookie no celular continuam precisando de conferência
  humana a cada entrega de tela — foi assim que o erro do `FormData`
  escapou da fumaça pela API.
- **D1 remoto e limites da Cloudflare**: testes usam SQLite local; cota de
  CPU do PBKDF2 e comportamento do deploy só aparecem no ambiente de teste
  publicado.
- **Carga e concorrência**: além do uso único do convite por `UPDATE`
  condicional, não há teste de chamadas simultâneas nem de volume.
- **Acessibilidade e visual**: sem teste automatizado; conferência manual.

## Ao corrigir um erro

1. Escreva primeiro o teste que reproduz o erro do jeito que ele acontece
   (inclusive a regra do navegador, se for tela).
2. Corrija na raiz, rode `npm run typecheck && npm test`.
3. Registre sintoma, causa, correção e lição em
   [ERROS-E-CORRECOES.md](ERROS-E-CORRECOES.md) e a mudança no
   [../CHANGELOG.md](../CHANGELOG.md), na mesma rodada.
4. Erro conhecido ainda não corrigido fica marcado e listado para a dona —
   nunca ajuste o teste para passar.
