// Repositories — produtos/fornecedores (SQL).
//
// Recebe ProdutoEntrada já validada (dto/) e devolve Produto do domínio,
// com preço de venda e lucro calculados no servidor (domain/regras.ts) —
// essas colunas não existem no banco de propósito, para nunca dessincronizar
// de custo/margem.

import { calcularPreco } from '../domain/regras';
import type { Produto, ProdutoEntrada } from '../domain/tipos';
import type { Db, ValorSql } from './db';
import { traduzirErroDeBanco } from './erros';

interface LinhaProduto {
  id: number;
  chave_origem: string | null;
  nome: string;
  categoria: string;
  descricao: string;
  quantidade: string;
  fornecedor: string;
  contato_fornecedor: string;
  preco_custo_centavos: number | null;
  margem_bps: number | null;
  prazo: string;
  observacoes: string;
  criado_em: string;
  atualizado_em: string;
}

const paraProduto = (l: LinhaProduto): Produto => ({
  id: l.id,
  chaveOrigem: l.chave_origem,
  nome: l.nome,
  categoria: l.categoria,
  descricao: l.descricao,
  quantidade: l.quantidade,
  fornecedor: l.fornecedor,
  contatoFornecedor: l.contato_fornecedor,
  precoCustoCentavos: l.preco_custo_centavos,
  margemBps: l.margem_bps,
  // Preço de venda e lucro são sempre calculados no servidor.
  ...calcularPreco(l.preco_custo_centavos, l.margem_bps),
  prazo: l.prazo,
  observacoes: l.observacoes,
  criadoEm: l.criado_em,
  atualizadoEm: l.atualizado_em,
});

function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export interface RepositorioProdutos {
  listar(busca: string): Promise<Produto[]>;
  buscarPorId(id: number): Promise<Produto | null>;
  inserir(produto: ProdutoEntrada, agoraIso: string): Promise<Produto>;
  atualizar(id: number, produto: ProdutoEntrada, agoraIso: string): Promise<Produto>;
  /** Devolve quantas linhas foram apagadas (0 = não existia). */
  excluir(id: number): Promise<number>;
}

function valoresProduto(produto: ProdutoEntrada): ValorSql[] {
  return [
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
  ];
}

export function criarRepositorioProdutos(db: Db): RepositorioProdutos {
  async function buscarPorId(id: number): Promise<Produto | null> {
    const linha = await db.get<LinhaProduto>('SELECT * FROM produtos WHERE id = ?', [id]);
    return linha ? paraProduto(linha) : null;
  }

  return {
    buscarPorId,

    async listar(busca) {
      const params: ValorSql[] = [];
      let onde = '';
      if (busca) {
        const termo = `%${escaparLike(busca)}%`;
        onde = `WHERE nome LIKE ? ESCAPE '\\' OR categoria LIKE ? ESCAPE '\\'
                   OR descricao LIKE ? ESCAPE '\\' OR fornecedor LIKE ? ESCAPE '\\'`;
        params.push(termo, termo, termo, termo);
      }
      const linhas = await db.all<LinhaProduto>(
        `SELECT * FROM produtos ${onde} ORDER BY categoria COLLATE NOCASE, nome COLLATE NOCASE`,
        params,
      );
      return linhas.map(paraProduto);
    },

    async inserir(produto, agoraIso) {
      try {
        const resultado = await db.run(
          `INSERT INTO produtos
             (chave_origem, nome, categoria, descricao, quantidade, fornecedor,
              contato_fornecedor, preco_custo_centavos, margem_bps, prazo, observacoes,
              criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [...valoresProduto(produto), agoraIso, agoraIso],
        );
        return (await buscarPorId(resultado.ultimoId ?? 0)) as Produto;
      } catch (erro) {
        return traduzirErroDeBanco(erro);
      }
    },

    async atualizar(id, produto, agoraIso) {
      try {
        await db.run(
          `UPDATE produtos SET chave_origem = ?, nome = ?, categoria = ?, descricao = ?,
             quantidade = ?, fornecedor = ?, contato_fornecedor = ?,
             preco_custo_centavos = ?, margem_bps = ?, prazo = ?, observacoes = ?,
             atualizado_em = ?
           WHERE id = ?`,
          [...valoresProduto(produto), agoraIso, id],
        );
      } catch (erro) {
        traduzirErroDeBanco(erro);
      }
      return (await buscarPorId(id)) as Produto;
    },

    async excluir(id) {
      const resultado = await db.run('DELETE FROM produtos WHERE id = ?', [id]);
      return resultado.changes;
    },
  };
}
