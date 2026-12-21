// Services — produtos/fornecedores: listar, criar, atualizar, excluir.
//
// Mesmas regras das lojas: produto inexistente é 404 nomeado, chave de
// origem duplicada é 409 nomeando o campo e, na atualização, o corpo só é
// lido/validado depois de confirmar que o produto existe (404 antes de
// 400, como sempre foi). Preço/lucro já vêm calculados do repositório.

import type { Produto, ProdutoEntrada } from '../domain/tipos';
import { produtoParaSaida, validarProduto } from '../dto/produtos';
import { CodigosErro, ErroApi, naoEncontrado } from '../http/erros';
import { ErroChaveOrigemDuplicada } from '../repositories/erros';
import type { Contexto } from './contexto';

export interface ServicoProdutos {
  listar(busca: string): Promise<{ itens: Produto[]; total: number }>;
  criar(produto: ProdutoEntrada): Promise<Produto>;
  atualizar(id: number, lerCorpo: () => Promise<unknown>): Promise<Produto>;
  excluir(id: number): Promise<{ ok: true; id: number }>;
}

function traduzirChaveDuplicada(erro: unknown): never {
  if (erro instanceof ErroChaveOrigemDuplicada) {
    throw new ErroApi(
      409,
      CodigosErro.CHAVE_ORIGEM_EM_USO,
      'Campo chaveOrigem: já existe um produto com esta chave de origem.',
      'chaveOrigem',
    );
  }
  throw erro;
}

export function criarServicoProdutos(ctx: Contexto): ServicoProdutos {
  return {
    async listar(busca) {
      const produtos = await ctx.produtos.listar(busca);
      return { itens: produtos.map(produtoParaSaida), total: produtos.length };
    },

    async criar(produto) {
      try {
        return produtoParaSaida(await ctx.produtos.inserir(produto, ctx.agora().toISOString()));
      } catch (erro) {
        return traduzirChaveDuplicada(erro);
      }
    },

    async atualizar(id, lerCorpo) {
      const atual = await ctx.produtos.buscarPorId(id);
      if (!atual) throw naoEncontrado('Produto');
      const produto = validarProduto(await lerCorpo(), atual);
      try {
        return produtoParaSaida(
          await ctx.produtos.atualizar(id, produto, ctx.agora().toISOString()),
        );
      } catch (erro) {
        return traduzirChaveDuplicada(erro);
      }
    },

    async excluir(id) {
      const apagados = await ctx.produtos.excluir(id);
      if (apagados === 0) throw naoEncontrado('Produto');
      return { ok: true, id };
    },
  };
}
