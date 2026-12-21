-- Migration inicial do site de gestão CardGraf SG.
-- Espelha SCHEMA_SQL em src/db.ts (o Worker também garante o schema na
-- primeira chamada, de forma idempotente). Migration aplicada não se edita:
-- crie a próxima.

CREATE TABLE IF NOT EXISTS config (
     chave TEXT PRIMARY KEY,
     valor TEXT NOT NULL
   );

CREATE TABLE IF NOT EXISTS usuarios (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     nome TEXT NOT NULL,
     usuario TEXT NOT NULL COLLATE NOCASE UNIQUE,
     senha_hash TEXT NOT NULL,
     papel TEXT NOT NULL CHECK (papel IN ('admin', 'parceiro')),
     criado_em TEXT NOT NULL
   );

CREATE TABLE IF NOT EXISTS sessoes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
     token_hash TEXT NOT NULL UNIQUE,
     criado_em TEXT NOT NULL,
     expira_em TEXT NOT NULL,
     revogada_em TEXT
   );

CREATE INDEX IF NOT EXISTS idx_sessoes_usuario ON sessoes(usuario_id);

CREATE TABLE IF NOT EXISTS convites (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     nome TEXT NOT NULL,
     usuario TEXT NOT NULL COLLATE NOCASE,
     codigo_hash TEXT NOT NULL UNIQUE,
     criado_por INTEGER REFERENCES usuarios(id),
     criado_em TEXT NOT NULL,
     expira_em TEXT NOT NULL,
     usado_em TEXT
   );

CREATE TABLE IF NOT EXISTS tentativas_login (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     usuario TEXT NOT NULL COLLATE NOCASE,
     ip TEXT NOT NULL,
     sucesso INTEGER NOT NULL DEFAULT 0,
     criado_em TEXT NOT NULL
   );

CREATE INDEX IF NOT EXISTS idx_tentativas_usuario_ip
     ON tentativas_login(usuario, ip, criado_em);

CREATE TABLE IF NOT EXISTS lojas (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     chave_origem TEXT UNIQUE,
     numero INTEGER,
     nome TEXT NOT NULL,
     categoria TEXT NOT NULL DEFAULT '',
     origem TEXT NOT NULL DEFAULT '',
     detalhe TEXT NOT NULL DEFAULT '',
     telefone TEXT NOT NULL DEFAULT '',
     instagram TEXT NOT NULL DEFAULT '',
     tipo TEXT NOT NULL DEFAULT 'WhatsApp' CHECK (tipo IN ('WhatsApp', 'DM')),
     mensagem TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'Não contatado',
     data_contato TEXT,
     observacoes TEXT NOT NULL DEFAULT '',
     responsavel TEXT NOT NULL DEFAULT '' CHECK (responsavel IN ('', 'Suelen', 'Parceiro')),
     data_retorno TEXT,
     criado_em TEXT NOT NULL,
     atualizado_em TEXT NOT NULL
   );

CREATE INDEX IF NOT EXISTS idx_lojas_tipo ON lojas(tipo);

CREATE INDEX IF NOT EXISTS idx_lojas_status ON lojas(status);

CREATE INDEX IF NOT EXISTS idx_lojas_categoria ON lojas(categoria);

CREATE INDEX IF NOT EXISTS idx_lojas_responsavel ON lojas(responsavel);

CREATE TABLE IF NOT EXISTS produtos (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     chave_origem TEXT UNIQUE,
     nome TEXT NOT NULL,
     categoria TEXT NOT NULL DEFAULT '',
     descricao TEXT NOT NULL DEFAULT '',
     quantidade TEXT NOT NULL DEFAULT '',
     fornecedor TEXT NOT NULL DEFAULT '',
     contato_fornecedor TEXT NOT NULL DEFAULT '',
     preco_custo_centavos INTEGER,
     margem_bps INTEGER,
     prazo TEXT NOT NULL DEFAULT '',
     observacoes TEXT NOT NULL DEFAULT '',
     criado_em TEXT NOT NULL,
     atualizado_em TEXT NOT NULL
   );

CREATE INDEX IF NOT EXISTS idx_produtos_categoria ON produtos(categoria);
