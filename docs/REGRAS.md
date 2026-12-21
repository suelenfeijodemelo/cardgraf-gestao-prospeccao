# Regras — Site de gestão CardGraf SG

Regras definidas pela dona do projeto. Elas valem para o comportamento do
site **e** para o jeito de trabalhar nele. Se um pedido contradisser este
documento, avise antes de executar — não corrija em silêncio nem decida
sozinho. Resumo operacional para agentes em [../AGENTS.md](../AGENTS.md).

## Regras de negócio

### Escopo

- O site cobre **resumo, prospecção de lojas e produtos/fornecedores** —
  exatamente o que ficou na planilha de origem.
- Aba ou funcionalidade removida da planilha (tarefas, pesquisa de
  petisqueiras) é **decisão da dona**: "somente o que tem lá". Não restaure
  sem ela pedir.
- Projeto separado do Sistema de Pedidos e da automação de WhatsApp:
  Worker, banco e repositório próprios. Nada de apontar para recursos
  `cardgraf-sistema*`.

### Pessoas e permissões

- Duas pessoas: **administradora** e **parceiro** (por convite).
- A administradora é criada no primeiro acesso, uma única vez; não existe
  senha padrão. Depois disso, o formulário de criação some.
- O parceiro entra por código de convite de uso único, válido por 7 dias,
  mostrado uma única vez; convite novo invalida o anterior do mesmo
  usuário. Ele cria a própria senha — ninguém compartilha senha.
- Administradora e parceiro têm o **mesmo poder** sobre lojas e produtos
  (ver, criar, editar, excluir).
- Só a administradora gerencia usuários: convite, desconectar aparelhos
  (revogar sessões) e excluir usuário. A administradora não exclui a si
  mesma nem a última administradora.
- Senha mínima de 8 caracteres. Sessão de 30 dias por aparelho, revogável.
  Login bloqueia após 5 falhas em 15 minutos (usuário + IP).

### Prospecção

- Meta do dia: **10 a 15 contatos**. "Contatos hoje" usa a data de contato
  no fuso `America/Recife`, independente do fuso do servidor.
- Situações fechadas: `Não contatado`, `Mensagem enviada`, `Respondeu`,
  `Pediu orçamento`, `Fechou pedido`, `Sem interesse`. Responsável fechado:
  vazio, `Suelen` ou `Parceiro`.
- Mensagem de prospecção **não oferece fotos**; termina com "Posso te
  enviar um orçamento sem compromisso?".
- Nenhuma loja fica sem botão de contato: link de contato tem prioridade,
  depois WhatsApp pelo telefone, depois Instagram (DM), sempre com
  "Copiar mensagem" quando o texto não vai pré-preenchido.
- `link_contato` só aceita URL `http`/`https` válida ou vazio.

### Produtos e dinheiro

- Dinheiro em **centavos** (inteiro), calculado **no servidor** — a tela
  nunca é a fonte do preço.
- Margem **sobre a venda**, em pontos-base (`margemBps`: 4000 = 40%, teto
  9900): `venda = round(custo / (1 − margem))`, `lucro = venda − custo`.
- Sem custo ou sem margem, venda e lucro são `null` e a tela mostra "—".
  Valor a pagar/preço **nunca aparece zerado** como se estivesse definido;
  custo zero conta como não informado.

### Seed e dados

- A planilha entra **uma única vez** (seed com flag), com
  `INSERT OR IGNORE` por `chaveOrigem`: edição feita no site nunca é
  sobrescrita e loja/produto excluído nunca ressuscita em republicação.
- **Seed real nunca entra no Git** (contém telefones das lojas), nem
  segredo, `.dev.vars`, `.env` ou backup do banco. Exemplo e teste usam
  dados fictícios óbvios.
- Erro de validação **nomeia o campo** em português
  (`Campo senha: ...`), nunca só "algo deu errado".

## Regras de trabalho

- Antes de mudar: repetir o que entendeu, mostrar o plano e **esperar o OK
  da dona**. No máximo **3 itens por rodada**, fazendo só o pedido e
  avisando o resto.
- Descrição de comportamento atual é em geral **relato de erro**, não
  pedido: separar "hoje acontece isto" de "você quer aquilo". Se o relato
  dela contradisser a explicação do agente, investigue o código antes de
  pedir nova tentativa.
- **Custo zero**: nenhum serviço pago, plano ou dependência nova sem a dona
  decidir com custo total, limites gratuitos, renovação e cancelamento
  ditos antes da primeira recomendação.
- **Dev primeiro**; produção só quando ela escrever **PUBLICAR** (ou
  autorizar aquela publicação específica). Autorização condicionada não
  vira permissão permanente.
- **Migration aplicada não se edita**: cria-se a próxima. Schema em
  `src/db.ts` e `migrations/` mudam juntos, na mesma rodada.
- **Erro corrigido ganha teste** de regressão que reproduz o erro. O
  esperado vem destas regras, não do código atual: erro conhecido fica
  marcado e listado para ela, sem ajustar o teste para passar; correção só
  com o OK dela.
- Teste pela API não prova a tela: formulário e fluxo visual se testam do
  jeito que ela usa, no aparelho, antes de dar como resolvido.
- **Docs e CHANGELOG junto com o código**, na mesma rodada. Commits por
  tema, em português, conferindo antes que nenhum segredo/seed/backup
  entrou.
- Nunca apagar banco, tabela, dados ou segredos sem ela confirmar. Backup
  antes de mudança grande no banco (ver [OPERACAO.md](OPERACAO.md)).
- Nunca gravar senha, chave ou backup no GitHub nem no chat; nunca pedir a
  senha dela no chat nem dar exemplo de senha utilizável.
- Ao terminar cada passo: dizer o que mudou, o que foi testado de verdade,
  o que não foi e o endereço de teste.
