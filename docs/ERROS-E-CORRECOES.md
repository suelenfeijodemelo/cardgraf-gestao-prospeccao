# Erros e correções — Site de gestão CardGraf SG

Registro dos erros reais que já aconteceram neste projeto: sintoma, causa,
correção e a lição que fica. Erro novo corrigido entra aqui na mesma rodada,
junto com o teste de regressão e o [CHANGELOG](../CHANGELOG.md). A ideia é
não pagar duas vezes pelo mesmo aprendizado.

---

## 1. Formulário enviava campos vazios: senha de 11 caracteres recusada como curta

**Quando:** 16/12/2026, primeiro acesso no ambiente de teste.

**Sintoma:** ao criar o acesso da administradora, o site recusava com
"Campo senha: deve ter pelo menos 8 caracteres" — mesmo com uma senha de
11 caracteres digitada. A mesma falha afetava login e aceitar convite,
porque os três formulários compartilhavam o caminho de envio. A primeira
explicação foi "senha curta" e depois "campo antigo na tela", fazendo a
dona tentar de novo; ela corrigiu: "não funcionou. deve haver algo errado
com o código". Estava certa.

**Causa:** a tela **desabilitava os campos do formulário antes de ler os
valores**. No navegador, campo desabilitado **não entra no `FormData`** —
então nome, usuário e senha chegavam vazios ao servidor, que recusava a
senha vazia como curta. De quebra, campo ausente podia virar o texto
`"null"` no corpo enviado. A fumaça feita pela API não pegou o erro,
porque pela API os campos iam preenchidos: o defeito era só do formulário,
do jeito que ela usa.

**Correção:**

- ler o `FormData` **antes** de travar/desabilitar os campos, nos três
  formulários de acesso;
- campo ausente nunca vira o texto `"null"`;
- tela de senha nova ganhou contador de caracteres ao vivo sob o campo
  (quantos digitou, quantos faltam), barra senha curta ou confirmação
  diferente na própria tela sem chamar o servidor, e botão Mostrar/Ocultar
  para conferir o digitado;
- aviso de erro antigo some ao digitar ou tentar de novo.

**Teste de regressão:** `tests/frontend.test.ts` reproduz a regra do
navegador (campo desabilitado fora do `FormData`) e confere que criar
administradora, login e convite enviam exatamente o que foi digitado —
inclusive a senha de 11 caracteres do relato original.

**Lição:** formulário web lê `FormData` antes de desabilitar qualquer
campo. E teste pela API não prova a tela: entrega de formulário só está
pronta depois de testar pelo formulário, do jeito que a usuária usa. Se o
relato dela contradisser a explicação do agente, investigue o código antes
de pedir nova tentativa.

---

## 2. Abas removidas da planilha tratadas como falta, quando eram decisão

**Quando:** definição do escopo, dezembro/2026.

**Sintoma:** a planilha de origem tinha abas que não entraram no site
(tarefas e pesquisa de petisqueiras). Sem registro, isso parecia escopo
incompleto a "completar" depois.

**Causa:** não era erro de código, e sim de leitura do escopo: a dona
apagou as abas da planilha e corrigiu que o site era **"somente o que tem
lá"** — resumo, prospecção e produtos/fornecedores. O que ela removeu foi
decisão, não lacuna.

**Correção:** escopo registrado como regra em [REGRAS.md](REGRAS.md) e no
[../README.md](../README.md): o site cobre o que ficou na planilha; aba
removida só volta se ela pedir.

**Lição:** quando ela diz que alterou uma planilha ou arquivo e pede para
verificar, releia a versão atual antes de construir qualquer coisa — e
trate o que ela apagou como decisão, não como falta a restaurar.

---

## 3. Seed real com telefones quase virando parte do repositório

**Quando:** desde a criação do projeto (risco permanente, não um incidente
consumado).

**Sintoma:** o site nasce da planilha real: 574 lojas com telefones. O
arquivo de seed (`seed-planilha.json`) precisa existir na raiz para o
deploy embutir a base inicial — exatamente o tipo de arquivo que um
`git add .` distraído commita, publicando telefones de terceiros num
repositório de portfólio.

**Causa:** o desenho "seed embutido no deploy" coloca dado real dentro da
pasta do projeto. Sem trava, dado real e código versionável se misturam.

**Correção (travas em camadas):**

- `seed-planilha.json` no `.gitignore`, com comentário dizendo o porquê;
  o mesmo para `.dev.vars`, `.env` e backups;
- `seed-exemplo.json` fictício versionado para rodar e estudar sem dado
  real;
- `src/seed-planilha.d.ts` permite typecheck num clone sem o arquivo real,
  para ninguém "precisar" commitar o seed para o projeto compilar;
- regra escrita em [../AGENTS.md](../AGENTS.md) e [REGRAS.md](REGRAS.md):
  seed real nunca commitar, conferir `git status` antes de cada commit;
- o mesmo cuidado vale para o `database_id` real: fica só no
  `wrangler.toml` local; o modelo versionável é `wrangler.example.toml`
  com placeholder.

**Lição:** dado real fora do repositório por construção (`.gitignore` +
exemplo fictício + regra escrita), não por memória de quem commita. Antes
de publicar o repositório, conferir o histórico inteiro — apagar depois
não desfaz o que já foi publicado.

---

## 4. Loja de WhatsApp sem telefone ficava sem botão de contato

**Quando:** dezembro/2026, antes da migration 0002.

**Sintoma:** 29 lojas de WhatsApp só tinham link curto
(`wa.me/message/...`), sem número de telefone. Sem telefone para montar
`wa.me/<telefone>`, essas lojas ficavam sem botão — justamente as que
precisavam de um toque para chamar.

**Causa:** o modelo inicial só conhecia telefone e Instagram como canais
de contato; o link curto da planilha (`link_botao`) não tinha onde morar
no banco nem na API.

**Correção:**

- coluna `link_contato` nas lojas (migration `0002`, espelhada em
  `src/db.ts` com `ALTER` idempotente para banco antigo);
- seed guarda o link curto só para loja de WhatsApp sem telefone
  utilizável; banco já semeado ganha os links uma única vez (flag
  `seed_link_contato_v1`), preenchendo só onde está vazio — link editado
  no site nunca é sobrescrito e loja apagada não volta;
- API expõe `link_contato` em listar/detalhe/criar/editar, validando URL
  `http`/`https` e nomeando o campo no erro;
- tela: botão abre o link direto + "Copiar mensagem" (igual DM), campo
  "Link de contato" no formulário, e nenhuma loja fica sem botão.

**Testes:** seed nos dois formatos, preenchimento único sem sobrescrever
edição nem ressuscitar exclusão, validação do campo e prioridade do link
sobre o telefone no botão (`tests/seed-dominio.test.ts`,
`tests/lojas-produtos.test.ts`, `tests/frontend.test.ts`).

**Lição:** canal de contato real nem sempre é um telefone: modele o link
pronto como cidadão de primeira classe, e preenchimento retroativo em
banco vivo é passada única com flag, nunca sobrescrita.

---

## 5. Produto sem preço aparecia como R$ 0,00

**Quando:** dezembro/2026.

**Sintoma:** produto sem custo ou sem margem mostrava "R$ 0,00" e "0%",
como se o preço já estivesse definido em zero. Margem vazia ainda podia
salvar como 0%, inventando um preço.

**Causa:** ausência de valor (`null`) sendo formatada como zero na tela e
campo vazio virando `0` no envio.

**Correção:** servidor devolve venda/lucro `null` sem custo ou sem margem
(custo zero conta como não informado); tela mostra "—" para indefinido e
salva margem vazia como vazia. Margem 0% **explícita** continua mostrando
o valor real, porque aí foi decisão de quem cadastrou.

**Lição:** valor a pagar/preço nunca aparece zerado nem como já definido —
indefinido se mostra como indefinido, em todas as telas e no servidor.
