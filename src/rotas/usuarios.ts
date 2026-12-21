// Rotas — controllers de usuários (/api/usuarios/*, só administradora).
//
// A guarda de administradora roda antes de ler o corpo, como sempre foi:
// sem permissão, a resposta é 401/403 mesmo com corpo inválido.

import { analisarCriarConvite } from '../dto/usuarios';
import { lerCorpoJson, sucesso } from '../http/envelope';
import type { ServicoAutenticacao } from '../services/autenticacao';
import type { ServicoUsuarios } from '../services/usuarios';

export interface RotasUsuarios {
  listar(request: Request): Promise<Response>;
  criarConvite(request: Request): Promise<Response>;
  excluir(request: Request, id: number): Promise<Response>;
  revogarSessoes(request: Request, id: number): Promise<Response>;
}

export function criarRotasUsuarios(
  autenticacao: ServicoAutenticacao,
  servico: ServicoUsuarios,
): RotasUsuarios {
  return {
    async listar(request) {
      await autenticacao.exigirAdmin(request);
      return sucesso(await servico.listar());
    },

    async criarConvite(request) {
      const admin = await autenticacao.exigirAdmin(request);
      const dados = analisarCriarConvite(await lerCorpoJson(request));
      return sucesso(await servico.criarConvite(admin, dados), 201);
    },

    async excluir(request, id) {
      const admin = await autenticacao.exigirAdmin(request);
      return sucesso(await servico.excluir(admin, id));
    },

    async revogarSessoes(request, id) {
      await autenticacao.exigirAdmin(request);
      return sucesso(await servico.revogarSessoes(id));
    },
  };
}
