# Manual — Site de gestão CardGraf SG (índice)

Este é o índice da documentação do site de gestão. Cada documento tem um
público; comece pelo seu:

| Documento | Para quem | O que tem |
|---|---|---|
| [GUIA-USO.md](GUIA-USO.md) | Quem usa o site no dia a dia | Primeiro acesso, convite, resumo, prospecção e produtos, sem termos técnicos |
| [INSTALACAO.md](INSTALACAO.md) | Quem vai rodar ou publicar | Rodar no computador, criar o banco, publicar na Cloudflare, backup |
| [ARQUITETURA.md](ARQUITETURA.md) | Quem vai mexer no código | Camadas, fluxo de uma requisição, banco, seed, decisões e trade-offs |
| [BANCO-DE-DADOS.md](BANCO-DE-DADOS.md) | Quem vai mexer no código e estuda | Diagrama ER das 7 tabelas do D1 (Mermaid + imagem), FK real × referência lógica e o papel de cada tabela |
| [REGRAS.md](REGRAS.md) | Dona do projeto e quem desenvolve | Regras de negócio e regras de trabalho que não se quebram |
| [OPERACAO.md](OPERACAO.md) | Quem cuida do site no ar | Ritual de publicação, backup, limites do plano gratuito, incidentes |
| [TESTES.md](TESTES.md) | Quem desenvolve | Estratégia, o que cada arquivo de teste cobre e o que falta |
| [ERROS-E-CORRECOES.md](ERROS-E-CORRECOES.md) | Quem desenvolve e estuda | Erros reais que já aconteceram: sintoma, causa, correção e lição |
| [postman/](postman/) | Quem testa a API | Coleção do Postman + ambientes local/dev (sem segredos) |

Fora desta pasta:

- [../README.md](../README.md) — visão geral e portfólio do projeto
- [../AGENTS.md](../AGENTS.md) — regras para agentes de código
- [../CHANGELOG.md](../CHANGELOG.md) — histórico de mudanças
- [../wrangler.example.toml](../wrangler.example.toml) — modelo de
  configuração (o `wrangler.toml` real, com o id do banco, fica fora do
  repositório público)

## Resumo do site em um parágrafo

Site interno da CardGraf SG com login para a administradora e um parceiro:
aba **Resumo** (contadores e meta do dia de 10–15 contatos), aba
**Prospecção** (574 lojas, botão que abre WhatsApp/Instagram com a mensagem
pronta) e aba **Produtos** (custo, margem, preço de venda calculado e
fornecedores). Fica na Cloudflare gratuita (custo zero), separado do
Sistema de Pedidos. Hoje está só no endereço de teste; o definitivo entra
após o teste da dona e o PUBLICAR dela.
