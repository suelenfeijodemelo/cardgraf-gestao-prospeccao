// Ajuda dos testes: banco SQLite real em memória (node:sqlite) com o mesmo
// SQL do D1, e um cliente HTTP mínimo chamando o handler do Worker direto.

import { DatabaseSync } from 'node:sqlite';
import type { Db, ValorSql } from '../src/repositories/db';
import { criarApp } from '../src/rotas/roteador';

export function criarDbTeste(): Db {
  const banco = new DatabaseSync(':memory:');
  const executar = (sql: string, params: ValorSql[] = []) =>
    banco.prepare(sql).run(...(params as (string | number | null)[]));
  return {
    async run(sql, params = []) {
      const resultado = executar(sql, params);
      return {
        changes: Number(resultado.changes),
        ultimoId: Number(resultado.lastInsertRowid) || null,
      };
    },
    async get<T>(sql: string, params: ValorSql[] = []) {
      const linha = banco
        .prepare(sql)
        .get(...(params as (string | number | null)[])) as T | undefined;
      return linha ?? null;
    },
    async all<T>(sql: string, params: ValorSql[] = []) {
      return banco
        .prepare(sql)
        .all(...(params as (string | number | null)[])) as T[];
    },
    async batch(comandos) {
      banco.exec('BEGIN');
      try {
        for (const comando of comandos) executar(comando.sql, comando.params ?? []);
        banco.exec('COMMIT');
      } catch (erro) {
        banco.exec('ROLLBACK');
        throw erro;
      }
    },
  };
}

export interface RespostaTeste {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: any;
  cookie: string | null;
  setCookie: string | null;
}

export interface ClienteTeste {
  chamar(
    metodo: string,
    caminho: string,
    opcoes?: { corpo?: unknown; cookie?: string | null; ip?: string },
  ): Promise<RespostaTeste>;
  avancarRelogio(ms: number): void;
  db: Db;
}

export const SEED_TESTE = {
  lojas: [
    {
      chaveOrigem: 'loja-1',
      numero: 1,
      nome: 'Loja Um',
      categoria: 'Roupas',
      origem: 'Google',
      detalhe: 'Candeias',
      telefone: '5581000000001',
      instagram: '',
      tipo: 'WhatsApp',
      mensagem:
        'Olá, Loja Um! Sou a Suelen, da CardGraf SG. Posso te enviar um orçamento sem compromisso?',
      status: 'Não contatado',
      dataContato: null,
      observacoes: '',
      responsavel: '',
      dataRetorno: null,
    },
    {
      chaveOrigem: 'loja-2',
      numero: 2,
      nome: 'Loja Dois',
      categoria: 'Calçados',
      origem: 'Instagram',
      detalhe: '',
      telefone: '',
      instagram: '@lojadois',
      tipo: 'DM',
      mensagem:
        'Olá, Loja Dois! Sou a Suelen, da CardGraf SG. Posso te enviar um orçamento sem compromisso?',
      status: 'Não contatado',
      dataContato: null,
      observacoes: '',
      responsavel: '',
      dataRetorno: null,
    },
    {
      chaveOrigem: 'loja-3',
      numero: 3,
      nome: 'Loja Três',
      categoria: 'Roupas',
      origem: 'Google',
      detalhe: 'Piedade',
      telefone: '5581000000003',
      instagram: '',
      tipo: 'WhatsApp',
      mensagem:
        'Olá, Loja Três! Sou a Suelen, da CardGraf SG. Posso te enviar um orçamento sem compromisso?',
      status: 'Não contatado',
      dataContato: null,
      observacoes: '',
      responsavel: '',
      dataRetorno: null,
    },
  ],
  produtos: [
    {
      chaveOrigem: 'produto-1',
      nome: 'Cartões de visita',
      categoria: 'Papelaria',
      descricao: 'Personalizados',
      quantidade: '',
      fornecedor: '',
      contatoFornecedor: '',
      precoCustoCentavos: 6000,
      margemBps: 4000,
      prazo: '',
      observacoes: '',
    },
    {
      chaveOrigem: 'produto-2',
      nome: 'Sacola kraft',
      categoria: 'Sacolas',
      descricao: '',
      quantidade: '',
      fornecedor: '',
      contatoFornecedor: '',
      precoCustoCentavos: null,
      margemBps: null,
      prazo: '',
      observacoes: '',
    },
  ],
};

export function criarCliente(seed: unknown = SEED_TESTE): ClienteTeste {
  const db = criarDbTeste();
  // 2026-12-16 12:00 em America/Recife (UTC-3).
  let relogio = new Date('2026-12-16T15:00:00.000Z');
  const app = criarApp({
    db,
    seed,
    agora: () => relogio,
    // Poucas iterações nos testes para rodar rápido; o padrão de produção
    // (100 mil) é conferido num teste próprio.
    iteracoesPbkdf2: 1000,
  });
  return {
    db,
    avancarRelogio(ms: number) {
      relogio = new Date(relogio.getTime() + ms);
    },
    async chamar(metodo, caminho, opcoes = {}) {
      const headers: Record<string, string> = {};
      if (opcoes.corpo !== undefined) headers['content-type'] = 'application/json';
      if (opcoes.cookie) headers['cookie'] = opcoes.cookie;
      if (opcoes.ip) headers['cf-connecting-ip'] = opcoes.ip;
      const resposta = await app(
        new Request(`http://localhost${caminho}`, {
          method: metodo,
          headers,
          body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
        }),
      );
      const setCookie = resposta.headers.get('set-cookie');
      const cookie = setCookie ? (setCookie.split(';')[0] ?? null) : null;
      return { status: resposta.status, json: await resposta.json(), cookie, setCookie };
    },
  };
}

/** Cria a administradora e devolve o cookie de sessão dela. */
export async function criarAdmin(cliente: ClienteTeste): Promise<string> {
  const resposta = await cliente.chamar('POST', '/api/auth/criar-admin', {
    corpo: { nome: 'Suelen', usuario: 'suelen', senha: 'senha-de-teste-1' },
  });
  if (resposta.status !== 201 || !resposta.cookie) {
    throw new Error(`criar-admin falhou: ${resposta.status} ${JSON.stringify(resposta.json)}`);
  }
  return resposta.cookie;
}

/** Convida e aceita o convite do parceiro; devolve cookie e id. */
export async function criarParceiro(
  cliente: ClienteTeste,
  cookieAdmin: string,
): Promise<{ cookie: string; id: number }> {
  const convite = await cliente.chamar('POST', '/api/usuarios/convite', {
    cookie: cookieAdmin,
    corpo: { nome: 'Parceiro', usuario: 'parceiro' },
  });
  if (convite.status !== 201) {
    throw new Error(`convite falhou: ${convite.status} ${JSON.stringify(convite.json)}`);
  }
  const aceite = await cliente.chamar('POST', '/api/auth/aceitar-convite', {
    corpo: { usuario: 'parceiro', codigo: convite.json.data.codigo, senha: 'senha-de-teste-2' },
  });
  if (aceite.status !== 201 || !aceite.cookie) {
    throw new Error(`aceitar-convite falhou: ${aceite.status} ${JSON.stringify(aceite.json)}`);
  }
  return { cookie: aceite.cookie, id: aceite.json.data.usuario.id };
}
