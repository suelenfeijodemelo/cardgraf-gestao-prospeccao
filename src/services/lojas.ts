// Services — lojas da prospecção: listar, detalhe, criar, atualizar, excluir.
//
// A guarda de login é aplicada no controller (rotas/lojas.ts). Aqui ficam
// as regras: loja inexistente é 404 nomeado e chave de origem duplicada é
// 409 nomeando o campo. Na atualização, o corpo só é lido/validado depois
// de confirmar que a loja existe (404 antes de 400, como sempre foi) — por
// isso atualizar recebe uma função que lê o corpo, e não o corpo pronto.

import type { Loja, LojaEntrada } from '../domain/tipos';
import { lojaParaSaida, validarLoja, type ConsultaLojas } from '../dto/lojas';
import { CodigosErro, ErroApi, naoEncontrado } from '../http/erros';
import { ErroChaveOrigemDuplicada } from '../repositories/erros';
import type { Contexto } from './contexto';

export interface ServicoLojas {
  listar(consulta: ConsultaLojas): Promise<{
    itens: Loja[];
    total: number;
    pagina: number;
    paginas: number;
    categorias: string[];
  }>;
  detalhe(id: number): Promise<Loja>;
  criar(loja: LojaEntrada): Promise<Loja>;
  atualizar(id: number, lerCorpo: () => Promise<unknown>): Promise<Loja>;
  excluir(id: number): Promise<{ ok: true; id: number }>;
}

function traduzirChaveDuplicada(erro: unknown): never {
  if (erro instanceof ErroChaveOrigemDuplicada) {
    throw new ErroApi(
      409,
      CodigosErro.CHAVE_ORIGEM_EM_USO,
      'Campo chaveOrigem: já existe uma loja com esta chave de origem.',
      'chaveOrigem',
    );
  }
  throw erro;
}

export function criarServicoLojas(ctx: Contexto): ServicoLojas {
  return {
    async listar(consulta) {
      const pagina = await ctx.lojas.listar(consulta);
      return {
        itens: pagina.itens.map(lojaParaSaida),
        total: pagina.total,
        pagina: consulta.pagina,
        paginas: Math.max(1, Math.ceil(pagina.total / consulta.tamanho)),
        categorias: pagina.categorias,
      };
    },

    async detalhe(id) {
      const loja = await ctx.lojas.buscarPorId(id);
      if (!loja) throw naoEncontrado('Loja');
      return lojaParaSaida(loja);
    },

    async criar(loja) {
      try {
        return lojaParaSaida(await ctx.lojas.inserir(loja, ctx.agora().toISOString()));
      } catch (erro) {
        return traduzirChaveDuplicada(erro);
      }
    },

    async atualizar(id, lerCorpo) {
      const atual = await ctx.lojas.buscarPorId(id);
      if (!atual) throw naoEncontrado('Loja');
      const loja = validarLoja(await lerCorpo(), atual);
      try {
        return lojaParaSaida(await ctx.lojas.atualizar(id, loja, ctx.agora().toISOString()));
      } catch (erro) {
        return traduzirChaveDuplicada(erro);
      }
    },

    async excluir(id) {
      const apagadas = await ctx.lojas.excluir(id);
      if (apagadas === 0) throw naoEncontrado('Loja');
      return { ok: true, id };
    },
  };
}
