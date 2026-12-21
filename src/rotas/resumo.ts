// Rotas — controller do resumo (/api/resumo): guarda de login + envelope.

import { sucesso } from '../http/envelope';
import type { ServicoAutenticacao } from '../services/autenticacao';
import type { ServicoResumo } from '../services/resumo';

export interface RotasResumo {
  resumo(request: Request): Promise<Response>;
}

export function criarRotasResumo(
  autenticacao: ServicoAutenticacao,
  servico: ServicoResumo,
): RotasResumo {
  return {
    async resumo(request) {
      await autenticacao.exigirUsuario(request);
      return sucesso(await servico.resumo());
    },
  };
}
