// Rotas — controllers de lojas (/api/lojas*).
//
// Controller fino: guarda de login, DTO de entrada/consulta, service,
// envelope. Na atualização o corpo é entregue ao service como função de
// leitura, para o 404 de loja inexistente vir antes da validação do corpo.

import { analisarConsultaLojas, validarLoja } from '../dto/lojas';
import { lerCorpoJson, sucesso } from '../http/envelope';
import type { ServicoAutenticacao } from '../services/autenticacao';
import type { ServicoLojas } from '../services/lojas';

export interface RotasLojas {
  listar(request: Request, url: URL): Promise<Response>;
  detalhe(request: Request, id: number): Promise<Response>;
  criar(request: Request): Promise<Response>;
  atualizar(request: Request, id: number): Promise<Response>;
  excluir(request: Request, id: number): Promise<Response>;
}

export function criarRotasLojas(
  autenticacao: ServicoAutenticacao,
  servico: ServicoLojas,
): RotasLojas {
  return {
    async listar(request, url) {
      await autenticacao.exigirUsuario(request);
      return sucesso(await servico.listar(analisarConsultaLojas(url)));
    },

    async detalhe(request, id) {
      await autenticacao.exigirUsuario(request);
      return sucesso(await servico.detalhe(id));
    },

    async criar(request) {
      await autenticacao.exigirUsuario(request);
      const loja = validarLoja(await lerCorpoJson(request));
      return sucesso(await servico.criar(loja), 201);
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
