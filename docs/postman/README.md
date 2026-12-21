# Postman — API do site de gestão CardGraf SG

Coleção e ambientes para testar a API na mão, sem segredos e só com dados
fictícios.

## Arquivos

| Arquivo | O que é |
|---|---|
| `cardgraf-gestao.postman_collection.json` | Coleção com as 21 rotas: autenticação, usuários/convite, resumo, lojas e produtos |
| `ambiente-local.postman_environment.json` | Ambiente `baseUrl = http://localhost:8787` (`npm run dev`) |
| `ambiente-dev.postman_environment.json` | Ambiente de teste remoto — troque `SEUSUBDOMINIO` pelo subdomínio real do Worker `cardgraf-gestao-dev` |

## Como usar

1. No Postman, **Import** e selecione os três arquivos.
2. Escolha o ambiente (local ou dev) no canto superior.
3. Rode **Autenticação → Status** para ver se precisa criar a
   administradora; depois **Criar administradora** (primeiro acesso) ou
   **Login**. A sessão é por cookie (`cg_sessao`, httpOnly): o Postman
   guarda o cookie no jar do domínio e as próximas chamadas já vão logadas
   — não há token para colar em header. No ambiente local (`http://`), se o
   cookie `Secure` não persistir, habilite cookies no Postman ou teste o
   fluxo pelo navegador.
4. **Gerar convite** salva o código na variável `codigoConvite`
   automaticamente; **Criar loja/produto** salvam `lojaId`/`produtoId` para
   detalhe, edição e exclusão. `usuarioId` você preenche a partir de
   **Listar usuários**.

## Cuidados

- Todos os exemplos são fictícios (loja, telefone e produto de exemplo).
  As senhas dos corpos são marcadores (`TROQUE-POR-UMA-SENHA-SUA`): troque
  pela sua no Postman e **nunca** exporte/commite ambiente com senha ou
  código de convite real.
- Respostas seguem o envelope `{ data }` / `{ erro: { codigo, mensagem,
  campo? } }`, com erro de validação nomeando o campo em português.
- Dinheiro em centavos e margem em pontos-base (`margemBps`: 4000 = 40%);
  preço de venda e lucro são calculados no servidor.
