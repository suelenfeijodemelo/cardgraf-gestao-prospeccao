# Operação — Site de gestão CardGraf SG

Como cuidar do site no ar: publicar, fazer backup, respeitar os limites do
plano gratuito e reagir quando algo quebra. Instalação passo a passo em
[INSTALACAO.md](INSTALACAO.md); regras em [REGRAS.md](REGRAS.md).

## Ambientes

| Ambiente | Worker | Banco D1 | Quem usa |
|---|---|---|---|
| Local | `wrangler dev` (localhost:8787) | D1 local em `.wrangler/` | Desenvolvimento e estudo, dados fictícios |
| Teste (dev remoto) | `cardgraf-gestao-dev` (`*.workers.dev`) | `cardgraf-gestao-db-dev` | Teste da dona antes de valer |
| Produção | ainda não existe | ainda não existe | Só após o teste dela e o **PUBLICAR** |

Este projeto nunca aponta para recursos `cardgraf-sistema*` (Sistema de
Pedidos). O `database_id` real fica só no `wrangler.toml` local, fora do
repositório público; o modelo versionável é `wrangler.example.toml`.

## Ritual de publicação

Vale para atualizar o ambiente de teste e, um dia, para produção. Produção
só com a dona escrevendo **PUBLICAR** (ou autorizando aquela publicação
específica); autorização de uma vez não vale para a próxima.

1. **Confirmar o escopo**: o que vai subir, em no máximo 3 itens por
   rodada, com o OK dela no plano.
2. **Backup antes** se a mudança mexe no banco (migration, limpeza, seed):
   export do D1 fora do Git (abaixo) e conferência de que o arquivo
   gerou com tamanho plausível.
3. **Conferências locais**: `npm run typecheck` e `npm test` verdes;
   `git status` limpo de seed real, `.dev.vars`, backup ou `wrangler.toml`
   preenchido.
4. **Migrations listadas**: se há migration nova, ela está em
   `migrations/`, espelhada em `src/db.ts`, e é aplicada no remoto
   (`npm run db:migrate:dev`) — nunca editar migration já aplicada.
5. **Deploy**: `npm run deploy:dev`.
6. **Conferência no ar**: abrir o endereço, entrar, conferir resumo,
   prospecção (botões de WhatsApp, DM e link curto) e produtos (preço e
   "—"). Tela nova ou corrigida precisa de teste visual no aparelho dela
   antes de ser dada como resolvida — teste pela API não prova a tela.
7. **Avisar**: o que mudou, o que foi testado de verdade, o que não foi e o
   endereço de teste. CHANGELOG atualizado na mesma rodada.

Se algo falhar no meio: pare, diga com precisão o que já mudou e o que
falta, e não apresente estado parcial como pronto nem como intocado.

## Backup

Os dados vivos (lojas editadas, produtos, usuários) ficam só no D1 — a
planilha é a cópia de origem, não um backup do que foi editado no site.

- **Quando**: antes de qualquer mudança grande no banco e no ritual de
  publicação que mexe no banco. Como rotina, um export periódico (ex.:
  semanal, ou a cada rodada grande de prospecção) guardado em lugar
  privado.
- **Como**:

  ```bash
  npx wrangler d1 export cardgraf-gestao-db-dev --remote \
    --output=backup-gestao-AAAA-MM-DD.sql
  ```

- **Onde guardar**: fora do Git, em pasta privada sem compartilhamento nem
  link público. O export contém telefones das lojas, hashes de senha e
  sessões — trate como dado sensível.
- **Restaurar**: criar um D1 novo, apontar o `wrangler.toml` local para
  ele, rodar
  `npx wrangler d1 execute <banco> --remote --file=backup-gestao-AAAA-MM-DD.sql`
  e conferir login + resumo antes de considerar restaurado. Backup que
  nunca foi restaurado em teste é esperança, não backup: vale testar a
  restauração num banco descartável de tempos em tempos.

## Limites do plano gratuito (custo zero)

- Requisições e CPU têm teto diário/por invocação **na conta toda** da
  Cloudflare (vale para os outros projetos dela também). Para duas pessoas
  usando, sobra folga; automação chamando a API em volume mudaria a conta.
- A tela estática não consome invocação do Worker (asset na borda); só
  `/api/*` conta.
- O login é a chamada mais pesada (PBKDF2, 100 mil iterações). Se um dia o
  login falhar por limite de CPU, as iterações podem ser reduzidas sem
  invalidar senhas — o número fica registrado no próprio hash.
- Nada de serviço pago ou dependência nova sem a dona decidir com custo
  total, limites e renovação ditos antes.

## Cuidados recorrentes

- **Convite vazado ou parceiro saiu**: gere convite novo (invalida o
  anterior), desconecte os aparelhos dele ou exclua o usuário na aba
  Usuários — as sessões caem na hora.
- **Senha da administradora esquecida**: não há recuperação pela tela.
  Caminho é mexer direto no banco com backup antes (ver
  [INSTALACAO.md](INSTALACAO.md), "Erros comuns"). Prevenção: senha guardada
  em lugar seguro dela.
- **Seed**: republicar não reaplica o seed nem ressuscita exclusão. Se o
  resumo de um ambiente novo vier zerado ou com dados de exemplo, o
  problema é o `seed-planilha.json` que foi embutido no deploy — confira o
  arquivo local antes de republicar.
- **Logs**: `observability` está ligada no `wrangler.toml`; erro interno da
  API aparece no log do Worker (`console.error`) e para a tela vira só
  "Algo deu errado no servidor". Ao investigar, olhe o log antes de pedir
  para ela tentar de novo.

## Incidentes já conhecidos

Sintoma, causa, correção e lição em
[ERROS-E-CORRECOES.md](ERROS-E-CORRECOES.md). O principal: formulário que
desabilitava os campos antes de ler o `FormData` e enviava tudo vazio —
senha longa recusada como curta. Se um relato dela contradisser a sua
explicação, investigue o código antes de pedir nova tentativa.
