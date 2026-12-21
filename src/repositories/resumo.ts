// Repositories — contagens do resumo (SQL de agregação).
//
// Só conta; quem monta o resumo que a tela recebe (status zerados, meta do
// dia) é services/resumo.ts. As consultas rodam na mesma ordem de sempre.

import type { Db, ValorSql } from './db';

export interface ContagensResumo {
  porStatusLinhas: Array<{ status: string; total: number }>;
  totalLojas: number;
  whatsapp: number;
  dm: number;
  comResponsavel: number;
  retornosAgendados: number;
  retornosVencidos: number;
  contatosHoje: number;
  totalProdutos: number;
  produtosComPreco: number;
}

export interface RepositorioResumo {
  contar(hoje: string): Promise<ContagensResumo>;
}

export function criarRepositorioResumo(db: Db): RepositorioResumo {
  const contar = async (sql: string, params: ValorSql[] = []) =>
    (await db.get<{ total: number }>(sql, params))?.total ?? 0;

  return {
    async contar(hoje) {
      const porStatusLinhas = await db.all<{ status: string; total: number }>(
        'SELECT status, COUNT(*) AS total FROM lojas GROUP BY status',
      );
      return {
        porStatusLinhas,
        totalLojas: await contar('SELECT COUNT(*) AS total FROM lojas'),
        whatsapp: await contar("SELECT COUNT(*) AS total FROM lojas WHERE tipo = 'WhatsApp'"),
        dm: await contar("SELECT COUNT(*) AS total FROM lojas WHERE tipo = 'DM'"),
        comResponsavel: await contar(
          "SELECT COUNT(*) AS total FROM lojas WHERE responsavel <> ''",
        ),
        retornosAgendados: await contar(
          'SELECT COUNT(*) AS total FROM lojas WHERE data_retorno IS NOT NULL',
        ),
        retornosVencidos: await contar(
          'SELECT COUNT(*) AS total FROM lojas WHERE data_retorno IS NOT NULL AND data_retorno < ?',
          [hoje],
        ),
        contatosHoje: await contar(
          'SELECT COUNT(*) AS total FROM lojas WHERE data_contato = ?',
          [hoje],
        ),
        totalProdutos: await contar('SELECT COUNT(*) AS total FROM produtos'),
        produtosComPreco: await contar(
          `SELECT COUNT(*) AS total FROM produtos
            WHERE preco_custo_centavos IS NOT NULL AND margem_bps IS NOT NULL`,
        ),
      };
    },
  };
}
