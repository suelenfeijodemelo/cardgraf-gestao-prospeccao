// Repositories — gravação do seed inicial (SQL).
//
// INSERT OR IGNORE por chaveOrigem, em lotes pequenos por causa do limite
// de variáveis do D1, e flags na tabela config para rodar uma única vez —
// assim, loja apagada depois não volta e edição feita no site nunca é
// sobrescrita pelo seed. Quem decide quando aplicar é services/seed.ts.

import type { LojaEntrada, ProdutoEntrada } from '../domain/tipos';
import type { ComandoSql, Db } from './db';

export const CHAVE_CONFIG_SEED = 'seed_aplicado_v1';
export const CHAVE_CONFIG_SEED_LINK_CONTATO = 'seed_link_contato_v1';
const TAMANHO_LOTE = 25;

const SQL_INSERT_LOJA = `INSERT OR IGNORE INTO lojas
  (chave_origem, numero, nome, categoria, origem, detalhe, telefone, link_contato,
   instagram, tipo, mensagem, status, data_contato, observacoes, responsavel,
   data_retorno, criado_em, atualizado_em)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

// Preenchimento único do link_contato em banco já semeado: só onde ainda
// está vazio, para nunca sobrescrever link editado no site.
const SQL_PREENCHER_LINK_CONTATO = `UPDATE lojas SET link_contato = ?
  WHERE chave_origem = ? AND (link_contato IS NULL OR link_contato = '')`;

const SQL_INSERT_PRODUTO = `INSERT OR IGNORE INTO produtos
  (chave_origem, nome, categoria, descricao, quantidade, fornecedor,
   contato_fornecedor, preco_custo_centavos, margem_bps, prazo, observacoes,
   criado_em, atualizado_em)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

export interface RepositorioSeed {
  /** Flags já gravadas (seed aplicado / link_contato preenchido). */
  lerFlags(): Promise<{ seedAplicado: boolean; linkPreenchido: boolean }>;
  gravarFlag(chave: string, agoraIso: string): Promise<void>;
  /**
   * Grava lojas + produtos + preenchimento de link, nesta ordem, em lotes.
   * Loja que já existia antes do seed (INSERT OR IGNORE não a tocou) também
   * ganha o link, se ainda estiver vazio.
   */
  gravarSeed(lojas: LojaEntrada[], produtos: ProdutoEntrada[], agoraIso: string): Promise<void>;
  /** Só o preenchimento do link_contato; devolve quantas lojas tinham link. */
  preencherLinksContato(lojas: LojaEntrada[]): Promise<number>;
}

export function criarRepositorioSeed(db: Db): RepositorioSeed {
  async function executarEmLotes(comandos: ComandoSql[]): Promise<void> {
    for (let i = 0; i < comandos.length; i += TAMANHO_LOTE) {
      await db.batch(comandos.slice(i, i + TAMANHO_LOTE));
    }
  }

  function comandosLink(lojas: LojaEntrada[]): ComandoSql[] {
    return lojas
      .filter((loja) => loja.link_contato && loja.chaveOrigem)
      .map((loja) => ({
        sql: SQL_PREENCHER_LINK_CONTATO,
        params: [loja.link_contato, loja.chaveOrigem] as (string | number | null)[],
      }));
  }

  return {
    async lerFlags() {
      const [jaAplicado, linkJaPreenchido] = await Promise.all([
        db.get<{ valor: string }>('SELECT valor FROM config WHERE chave = ?', [CHAVE_CONFIG_SEED]),
        db.get<{ valor: string }>('SELECT valor FROM config WHERE chave = ?', [
          CHAVE_CONFIG_SEED_LINK_CONTATO,
        ]),
      ]);
      return { seedAplicado: !!jaAplicado, linkPreenchido: !!linkJaPreenchido };
    },

    async gravarFlag(chave, agoraIso) {
      await db.run('INSERT OR REPLACE INTO config (chave, valor) VALUES (?, ?)', [chave, agoraIso]);
    },

    async gravarSeed(lojas, produtos, agoraIso) {
      const comandos: ComandoSql[] = [
        ...lojas.map((loja) => ({
          sql: SQL_INSERT_LOJA,
          params: [
            loja.chaveOrigem,
            loja.numero,
            loja.nome,
            loja.categoria,
            loja.origem,
            loja.detalhe,
            loja.telefone,
            loja.link_contato,
            loja.instagram,
            loja.tipo,
            loja.mensagem,
            loja.status,
            loja.dataContato,
            loja.observacoes,
            loja.responsavel,
            loja.dataRetorno,
            agoraIso,
            agoraIso,
          ] as (string | number | null)[],
        })),
        ...produtos.map((produto) => ({
          sql: SQL_INSERT_PRODUTO,
          params: [
            produto.chaveOrigem,
            produto.nome,
            produto.categoria,
            produto.descricao,
            produto.quantidade,
            produto.fornecedor,
            produto.contatoFornecedor,
            produto.precoCustoCentavos,
            produto.margemBps,
            produto.prazo,
            produto.observacoes,
            agoraIso,
            agoraIso,
          ] as (string | number | null)[],
        })),
        ...comandosLink(lojas),
      ];
      await executarEmLotes(comandos);
    },

    async preencherLinksContato(lojas) {
      const comandos = comandosLink(lojas);
      await executarEmLotes(comandos);
      return comandos.length;
    },
  };
}
