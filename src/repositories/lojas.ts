// Repositories — lojas da prospecção (SQL).
//
// Recebe LojaEntrada já validada (dto/) e devolve Loja do domínio; linha
// crua do banco não sai daqui. A busca usa LIKE com escape para % e _
// digitados pela pessoa não virarem curinga.

import type { Loja, LojaEntrada } from '../domain/tipos';
import type { Db, ValorSql } from './db';
import { traduzirErroDeBanco } from './erros';

interface LinhaLoja {
  id: number;
  chave_origem: string | null;
  numero: number | null;
  nome: string;
  categoria: string;
  origem: string;
  detalhe: string;
  telefone: string;
  link_contato: string;
  instagram: string;
  tipo: Loja['tipo'];
  mensagem: string;
  status: Loja['status'];
  data_contato: string | null;
  observacoes: string;
  responsavel: Loja['responsavel'];
  data_retorno: string | null;
  criado_em: string;
  atualizado_em: string;
}

const paraLoja = (l: LinhaLoja): Loja => ({
  id: l.id,
  chaveOrigem: l.chave_origem,
  numero: l.numero,
  nome: l.nome,
  categoria: l.categoria,
  origem: l.origem,
  detalhe: l.detalhe,
  telefone: l.telefone,
  link_contato: l.link_contato ?? '',
  instagram: l.instagram,
  tipo: l.tipo,
  mensagem: l.mensagem,
  status: l.status,
  dataContato: l.data_contato,
  observacoes: l.observacoes,
  responsavel: l.responsavel,
  dataRetorno: l.data_retorno,
  criadoEm: l.criado_em,
  atualizadoEm: l.atualizado_em,
});

function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export interface FiltrosLojas {
  busca: string;
  tipo?: string;
  categoria?: string;
  status?: string;
  responsavel?: string;
  pagina: number;
  tamanho: number;
}

export interface PaginaLojas {
  itens: Loja[];
  total: number;
  categorias: string[];
}

export interface RepositorioLojas {
  listar(filtros: FiltrosLojas): Promise<PaginaLojas>;
  buscarPorId(id: number): Promise<Loja | null>;
  inserir(loja: LojaEntrada, agoraIso: string): Promise<Loja>;
  atualizar(id: number, loja: LojaEntrada, agoraIso: string): Promise<Loja>;
  /** Devolve quantas linhas foram apagadas (0 = não existia). */
  excluir(id: number): Promise<number>;
}

const COLUNAS_LOJA =
  'chave_origem, numero, nome, categoria, origem, detalhe, telefone, link_contato, instagram, tipo, mensagem, status, data_contato, observacoes, responsavel, data_retorno';

function valoresLoja(loja: LojaEntrada): ValorSql[] {
  return [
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
  ];
}

export function criarRepositorioLojas(db: Db): RepositorioLojas {
  async function buscarPorId(id: number): Promise<Loja | null> {
    const linha = await db.get<LinhaLoja>('SELECT * FROM lojas WHERE id = ?', [id]);
    return linha ? paraLoja(linha) : null;
  }

  return {
    buscarPorId,

    async listar(filtros) {
      const condicoes: string[] = [];
      const params: ValorSql[] = [];
      if (filtros.busca) {
        const termo = `%${escaparLike(filtros.busca)}%`;
        condicoes.push(
          `(nome LIKE ? ESCAPE '\\' OR categoria LIKE ? ESCAPE '\\' OR detalhe LIKE ? ESCAPE '\\'
            OR telefone LIKE ? ESCAPE '\\' OR link_contato LIKE ? ESCAPE '\\'
            OR instagram LIKE ? ESCAPE '\\' OR observacoes LIKE ? ESCAPE '\\')`,
        );
        params.push(termo, termo, termo, termo, termo, termo, termo);
      }
      for (const [valor, coluna] of [
        [filtros.tipo, 'tipo'],
        [filtros.categoria, 'categoria'],
        [filtros.status, 'status'],
        [filtros.responsavel, 'responsavel'],
      ] as const) {
        if (valor !== undefined) {
          condicoes.push(`${coluna} = ?`);
          params.push(valor);
        }
      }
      const onde = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
      const total =
        (await db.get<{ total: number }>(`SELECT COUNT(*) AS total FROM lojas ${onde}`, params))
          ?.total ?? 0;
      const linhas = await db.all<LinhaLoja>(
        `SELECT * FROM lojas ${onde}
          ORDER BY numero IS NULL, numero, nome COLLATE NOCASE
          LIMIT ? OFFSET ?`,
        [...params, filtros.tamanho, (filtros.pagina - 1) * filtros.tamanho],
      );
      const categorias = await db.all<{ categoria: string }>(
        "SELECT DISTINCT categoria FROM lojas WHERE categoria <> '' ORDER BY categoria COLLATE NOCASE",
      );
      return {
        itens: linhas.map(paraLoja),
        total,
        categorias: categorias.map((c) => c.categoria),
      };
    },

    async inserir(loja, agoraIso) {
      try {
        const resultado = await db.run(
          `INSERT INTO lojas (${COLUNAS_LOJA}, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [...valoresLoja(loja), agoraIso, agoraIso],
        );
        return (await buscarPorId(resultado.ultimoId ?? 0)) as Loja;
      } catch (erro) {
        return traduzirErroDeBanco(erro);
      }
    },

    async atualizar(id, loja, agoraIso) {
      try {
        await db.run(
          `UPDATE lojas SET chave_origem = ?, numero = ?, nome = ?, categoria = ?, origem = ?,
             detalhe = ?, telefone = ?, link_contato = ?, instagram = ?, tipo = ?, mensagem = ?,
             status = ?, data_contato = ?, observacoes = ?, responsavel = ?, data_retorno = ?,
             atualizado_em = ?
           WHERE id = ?`,
          [...valoresLoja(loja), agoraIso, id],
        );
      } catch (erro) {
        traduzirErroDeBanco(erro);
      }
      return (await buscarPorId(id)) as Loja;
    },

    async excluir(id) {
      const resultado = await db.run('DELETE FROM lojas WHERE id = ?', [id]);
      return resultado.changes;
    },
  };
}
