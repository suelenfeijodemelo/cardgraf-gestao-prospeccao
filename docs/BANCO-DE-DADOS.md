# Banco de dados — diagrama ER (Cloudflare D1 / SQLite)

Mapa das tabelas do site de gestão, conferido nas migrations
`migrations/0001_inicial.sql` e `0002_link_contato_lojas.sql` (schema
espelhado em `src/db.ts`). Só estrutura: nenhum dado real neste
documento nem na imagem. Datas e horários são texto ISO (`TEXT`),
como é costume no SQLite.

![Diagrama ER do banco da gestão](diagramas/banco-de-dados-er.png)

## Como ler

- **PK** = chave primária (identifica a linha, não repete).
  **UK** = único (não repete). **FK** = chave estrangeira de verdade:
  o próprio banco garante que o valor existe na outra tabela.
- Linha contínua no Mermaid (`--`) = FK real. Linha pontilhada (`..`)
  = **referência lógica**: a ligação existe só pelo valor guardado —
  o banco não confere. Aqui há **duas FKs reais**, as duas saindo de
  `usuarios`; `lojas` e `produtos` não se ligam a nenhuma outra
  tabela.

## Diagrama (Mermaid)

```mermaid
erDiagram
    usuarios ||--o{ sessoes : "FK usuario_id, ON DELETE CASCADE"
    usuarios ||--o{ convites : "FK criado_por"
    usuarios }o..o{ tentativas_login : "lógico: usuario em texto, sem FK"

    config {
        TEXT chave PK
        TEXT valor
    }
    usuarios {
        INTEGER id PK "autoincremento"
        TEXT nome
        TEXT usuario UK "sem diferenciar maiúsculas"
        TEXT senha_hash "só o hash, nunca a senha"
        TEXT papel "CHECK: admin ou parceiro"
        TEXT criado_em
    }
    sessoes {
        INTEGER id PK "autoincremento"
        INTEGER usuario_id FK
        TEXT token_hash UK "só o hash, nunca o token"
        TEXT criado_em
        TEXT expira_em
        TEXT revogada_em
    }
    convites {
        INTEGER id PK "autoincremento"
        TEXT nome
        TEXT usuario
        TEXT codigo_hash UK "só o hash do código"
        INTEGER criado_por FK "quem convidou"
        TEXT criado_em
        TEXT expira_em
        TEXT usado_em
    }
    tentativas_login {
        INTEGER id PK "autoincremento"
        TEXT usuario "lógico: texto digitado, sem FK"
        TEXT ip
        INTEGER sucesso "0 ou 1"
        TEXT criado_em
    }
    lojas {
        INTEGER id PK "autoincremento"
        TEXT chave_origem UK "identidade vinda da planilha/seed"
        INTEGER numero
        TEXT nome
        TEXT categoria
        TEXT origem
        TEXT detalhe
        TEXT telefone
        TEXT instagram
        TEXT link_contato "migration 0002"
        TEXT tipo "CHECK: WhatsApp ou DM"
        TEXT mensagem
        TEXT status
        TEXT data_contato
        TEXT observacoes
        TEXT responsavel "CHECK: vazio, Suelen ou Parceiro (texto, sem FK)"
        TEXT data_retorno
        TEXT criado_em
        TEXT atualizado_em
    }
    produtos {
        INTEGER id PK "autoincremento"
        TEXT chave_origem UK "identidade vinda da planilha/seed"
        TEXT nome
        TEXT categoria
        TEXT descricao
        TEXT quantidade
        TEXT fornecedor
        TEXT contato_fornecedor
        INTEGER preco_custo_centavos "dinheiro em centavos"
        INTEGER margem_bps "margem em pontos-base: 4000 = 40%"
        TEXT prazo
        TEXT observacoes
        TEXT criado_em
        TEXT atualizado_em
    }
```

## Para que serve cada tabela (linguagem simples)

| Tabela | Papel |
|---|---|
| `config` | Ajustes internos chave/valor, incluindo a marca de que o seed já foi aplicado uma única vez. |
| `usuarios` | Quem entra no site: administradora e parceiro. Senha só como hash; `usuario` é único sem diferenciar maiúsculas. |
| `sessoes` | Logins abertos: só o hash do token, com validade e revogação. FK real para `usuarios` — apagar o usuário apaga as sessões dele (`ON DELETE CASCADE`). |
| `convites` | Convite para o parceiro criar a conta: código só como hash, com validade e marca de uso. FK real `criado_por → usuarios` (quem convidou). |
| `tentativas_login` | Registro de tentativas de entrar (usuário digitado, IP, sucesso ou não) para travar força bruta. O `usuario` é texto livre, sem FK — de propósito: tentativa com usuário inexistente também precisa ser registrada. |
| `lojas` | A prospecção: loja, contato (telefone, Instagram ou link curto), mensagem pronta, status, responsável e retorno. `responsavel` é texto com valores fixos, não ligação com `usuarios`. |
| `produtos` | Produtos e fornecedores: custo em centavos e margem em pontos-base; preço de venda e lucro são calculados no servidor, não guardados. Sem custo ou sem margem, preço é `null`, nunca zero. |

Índices de apoio (não aparecem no desenho): `sessoes` por usuário;
`tentativas_login` por usuário+IP+data; `lojas` por tipo, status,
categoria e responsável; `produtos` por categoria.

Mudança de schema é sempre migration numerada nova **e** o espelho em
`src/db.ts` na mesma rodada (ver [`../AGENTS.md`](../AGENTS.md)); ao
criar uma, atualize este documento e a imagem junto.
