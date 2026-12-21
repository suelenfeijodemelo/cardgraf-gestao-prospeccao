// Services — resumo da tela inicial: monta os números que a tela mostra a
// partir das contagens do repositório, com "hoje" no fuso America/Recife e
// a meta diária de prospecção (10 a 15 lojas).

import { hojeRecife } from '../domain/regras';
import { STATUS_LOJA } from '../domain/tipos';
import type { Contexto } from './contexto';

export interface Resumo {
  totalLojas: number;
  whatsapp: number;
  dm: number;
  porStatus: Record<string, number>;
  naoContatadas: number;
  comResponsavel: number;
  retornosAgendados: number;
  retornosVencidos: number;
  contatosHoje: number;
  hoje: string;
  metaDiaMin: number;
  metaDiaMax: number;
  totalProdutos: number;
  produtosComPreco: number;
}

export interface ServicoResumo {
  resumo(): Promise<Resumo>;
}

export function criarServicoResumo(ctx: Contexto): ServicoResumo {
  return {
    async resumo() {
      const hoje = hojeRecife(ctx.agora());
      const contagens = await ctx.resumo.contar(hoje);
      // Todos os status aparecem, mesmo zerados, para a tela não tratar falta.
      const porStatus: Record<string, number> = {};
      for (const status of STATUS_LOJA) porStatus[status] = 0;
      for (const linha of contagens.porStatusLinhas) porStatus[linha.status] = linha.total;
      return {
        totalLojas: contagens.totalLojas,
        whatsapp: contagens.whatsapp,
        dm: contagens.dm,
        porStatus,
        naoContatadas: porStatus['Não contatado'] ?? 0,
        comResponsavel: contagens.comResponsavel,
        retornosAgendados: contagens.retornosAgendados,
        retornosVencidos: contagens.retornosVencidos,
        contatosHoje: contagens.contatosHoje,
        hoje,
        metaDiaMin: 10,
        metaDiaMax: 15,
        totalProdutos: contagens.totalProdutos,
        produtosComPreco: contagens.produtosComPreco,
      };
    },
  };
}
