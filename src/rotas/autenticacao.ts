// Rotas — controllers de autenticação (/api/auth/*).
//
// Controller fino: lê/valida o corpo (dto/), chama o service e monta o
// envelope (http/). Sem regra de negócio e sem SQL. A ordem importa e é a
// de sempre: corpo validado antes da regra (ex.: criar-admin valida antes
// de conferir se já existe administradora).

import { analisarAceitarConvite, analisarLogin, validarNomeUsuarioSenha } from '../dto/usuarios';
import { lerCorpoJson, sucesso } from '../http/envelope';
import type { ServicoAutenticacao } from '../services/autenticacao';

export interface RotasAutenticacao {
  status(request: Request): Promise<Response>;
  criarAdmin(request: Request): Promise<Response>;
  login(request: Request): Promise<Response>;
  sair(request: Request): Promise<Response>;
  eu(request: Request): Promise<Response>;
  aceitarConvite(request: Request): Promise<Response>;
}

export function criarRotasAutenticacao(servico: ServicoAutenticacao): RotasAutenticacao {
  return {
    async status(request) {
      return sucesso(await servico.status(request));
    },

    async criarAdmin(request) {
      const dados = validarNomeUsuarioSenha(await lerCorpoJson(request));
      const { usuario, cookie } = await servico.criarAdmin(dados);
      return sucesso({ usuario }, 201, { 'set-cookie': cookie });
    },

    async login(request) {
      const dados = analisarLogin(await lerCorpoJson(request));
      const ip =
        request.headers.get('cf-connecting-ip') ??
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
        'sem-ip';
      const { usuario, cookie } = await servico.login(dados, ip);
      return sucesso({ usuario }, 200, { 'set-cookie': cookie });
    },

    async sair(request) {
      const { cookie } = await servico.sair(request);
      return sucesso({ ok: true }, 200, { 'set-cookie': cookie });
    },

    async eu(request) {
      return sucesso({ usuario: await servico.exigirUsuario(request) });
    },

    async aceitarConvite(request) {
      const dados = analisarAceitarConvite(await lerCorpoJson(request));
      const { usuario, cookie } = await servico.aceitarConvite(dados);
      return sucesso({ usuario }, 201, { 'set-cookie': cookie });
    },
  };
}
