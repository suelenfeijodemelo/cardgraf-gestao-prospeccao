// Repositories — acesso ao banco: interface pequena com o mesmo SQL no D1
// (produção/dev) e no node:sqlite (testes). Nenhuma biblioteca de ORM
// (custo zero). Todo o SQL do projeto mora em repositories/; services e
// rotas nunca escrevem SQL direto.

export type ValorSql = string | number | null;

export interface ComandoSql {
  sql: string;
  params?: ValorSql[];
}

export interface ResultadoRun {
  changes: number;
  ultimoId: number | null;
}

export interface Db {
  run(sql: string, params?: ValorSql[]): Promise<ResultadoRun>;
  get<T>(sql: string, params?: ValorSql[]): Promise<T | null>;
  all<T>(sql: string, params?: ValorSql[]): Promise<T[]>;
  /** Executa vários comandos em lote (transacional no D1 e no SQLite de teste). */
  batch(comandos: ComandoSql[]): Promise<void>;
}

/** Adaptador do D1 da Cloudflare (binding DB). */
export function criarDbD1(d1: D1Database): Db {
  const preparar = (sql: string, params: ValorSql[] = []) =>
    d1.prepare(sql).bind(...params);
  return {
    async run(sql, params = []) {
      const resultado = await preparar(sql, params).run();
      return {
        changes: resultado.meta.changes ?? 0,
        ultimoId: resultado.meta.last_row_id ?? null,
      };
    },
    async get<T>(sql: string, params: ValorSql[] = []) {
      return (await preparar(sql, params).first<T>()) ?? null;
    },
    async all<T>(sql: string, params: ValorSql[] = []) {
      const resultado = await preparar(sql, params).all<T>();
      return resultado.results ?? [];
    },
    async batch(comandos) {
      if (comandos.length === 0) return;
      await d1.batch(comandos.map((c) => preparar(c.sql, c.params ?? [])));
    },
  };
}

// Schema. Espelhado em migrations/ (0001 inicial, 0002 link_contato) — ao
// mudar um, mude o outro e crie uma migration nova (nunca edite aplicada).
export const SCHEMA_SQL: string[] = [
  `CREATE TABLE IF NOT EXISTS config (
     chave TEXT PRIMARY KEY,
     valor TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS usuarios (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     nome TEXT NOT NULL,
     usuario TEXT NOT NULL COLLATE NOCASE UNIQUE,
     senha_hash TEXT NOT NULL,
     papel TEXT NOT NULL CHECK (papel IN ('admin', 'parceiro')),
     criado_em TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS sessoes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
     token_hash TEXT NOT NULL UNIQUE,
     criado_em TEXT NOT NULL,
     expira_em TEXT NOT NULL,
     revogada_em TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS idx_sessoes_usuario ON sessoes(usuario_id)`,
  `CREATE TABLE IF NOT EXISTS convites (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     nome TEXT NOT NULL,
     usuario TEXT NOT NULL COLLATE NOCASE,
     codigo_hash TEXT NOT NULL UNIQUE,
     criado_por INTEGER REFERENCES usuarios(id),
     criado_em TEXT NOT NULL,
     expira_em TEXT NOT NULL,
     usado_em TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS tentativas_login (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     usuario TEXT NOT NULL COLLATE NOCASE,
     ip TEXT NOT NULL,
     sucesso INTEGER NOT NULL DEFAULT 0,
     criado_em TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_tentativas_usuario_ip
     ON tentativas_login(usuario, ip, criado_em)`,
  `CREATE TABLE IF NOT EXISTS lojas (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     chave_origem TEXT UNIQUE,
     numero INTEGER,
     nome TEXT NOT NULL,
     categoria TEXT NOT NULL DEFAULT '',
     origem TEXT NOT NULL DEFAULT '',
     detalhe TEXT NOT NULL DEFAULT '',
     telefone TEXT NOT NULL DEFAULT '',
     link_contato TEXT NOT NULL DEFAULT '',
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
   )`,
  `CREATE INDEX IF NOT EXISTS idx_lojas_tipo ON lojas(tipo)`,
  `CREATE INDEX IF NOT EXISTS idx_lojas_status ON lojas(status)`,
  `CREATE INDEX IF NOT EXISTS idx_lojas_categoria ON lojas(categoria)`,
  `CREATE INDEX IF NOT EXISTS idx_lojas_responsavel ON lojas(responsavel)`,
  `CREATE TABLE IF NOT EXISTS produtos (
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
   )`,
  `CREATE INDEX IF NOT EXISTS idx_produtos_categoria ON produtos(categoria)`,
];

/** Garante as tabelas (idempotente; roda na primeira chamada de cada instância). */
export async function garantirSchema(db: Db): Promise<void> {
  await db.batch(SCHEMA_SQL.map((sql) => ({ sql })));
  // Banco criado antes da migration 0002 já tem a tabela lojas sem a coluna
  // link_contato (CREATE TABLE IF NOT EXISTS não altera tabela existente).
  // O ALTER roda sempre; "coluna duplicada" só quer dizer que ela já existe
  // (banco novo, migration aplicada ou outra instância chegou antes).
  try {
    await db.run("ALTER TABLE lojas ADD COLUMN link_contato TEXT NOT NULL DEFAULT ''");
  } catch (erro) {
    if (!/duplicate column|already exists/i.test(String(erro))) throw erro;
  }
}
