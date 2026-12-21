// Rotas — controllers de produtos (/api/produtos*).
//
// Controller fino: guarda de login, DTO de entrada/consulta, service,
// envelope. Na atualização o corpo é entregue ao service como função de
// leitura, para o 404 de produto inexistente vir antes da validação.

import { analisarConsultaProdutos, validarProduto } from '../dto/produtos';
import { lerCorpoJson, sucesso } from '../http/envelope';
import type { ServicoAutenticacao } from '../services/autenticacao';
import type { ServicoProdutos } from '../services/produtos';

export interface RotasProdutos {
  listar(request: Request, url: URL): Promise<Response>;
  criar(request: Request): Promise<Response>;
  atualizar(request: Request, id: number): Promise<Response>;
  excluir(request: Request, id: number): Promise<Response>;
}

export function criarRotasProdutos(
  autenticacao: ServicoAutenticacao,
  servico: ServicoProdutos,
): RotasProdutos {
  return {
    async listar(request, url) {
      await autenticacao.exigirUsuario(request);
      return sucesso(await servico.listar(analisarConsultaProdutos(url).busca));
    },

    async criar(request) {
      await autenticacao.exigirUsuario(request);
      const produto = validarProduto(await lerCorpoJson(request));
      return sucesso(await servico.criar(produto), 201);
    },

    async atualizar(request, id) {
      await autenticacao.exigirUsuario(request);
      return sucesso(await servico.atualizar(id, () => lerCorpoJson(request)));
    },

    async excluir(request, id) {
      await autenticacao.exigirUsuario(request);
      return sucesso(await servico.excluir(id));
    },
  };
}
