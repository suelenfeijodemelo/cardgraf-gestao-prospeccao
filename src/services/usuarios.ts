// Services — gestão de usuários (só administradora): listar, gerar
// convite, excluir e desconectar aparelhos.
//
// A guarda de administradora é aplicada no controller (rotas/usuarios.ts)
// antes de ler o corpo, como sempre foi; aqui ficam as regras: ninguém
// exclui a si mesma, a última administradora não sai, convite novo invalida
// o anterior e o código só aparece uma vez (no banco fica só o hash).

import type { Usuario } from '../domain/tipos';
import { usuarioParaSaida } from '../dto/usuarios';
import { CodigosErro, ErroApi, naoEncontrado } from '../http/erros';
import { CONVITE_DIAS, gerarTokenAleatorio, hashToken } from '../seguranca/auth';
import type { Contexto } from './contexto';

export interface ServicoUsuarios {
  listar(): Promise<{ itens: Usuario[] }>;
  criarConvite(
    admin: Usuario,
    dados: { nome: string; usuario: string },
  ): Promise<{ codigo: string; expiraEm: string }>;
  excluir(admin: Usuario, id: number): Promise<{ ok: true; id: number }>;
  revogarSessoes(id: number): Promise<{ ok: true; id: number }>;
}

export function criarServicoUsuarios(ctx: Contexto): ServicoUsuarios {
  return {
    async listar() {
      const usuarios = await ctx.usuarios.listar();
      return { itens: usuarios.map(usuarioParaSaida) };
    },

    async criarConvite(admin, { nome, usuario }) {
      if (await ctx.usuarios.buscarPorLogin(usuario)) {
        throw new ErroApi(
          409,
          CodigosErro.USUARIO_EM_USO,
          `Campo usuario: o usuário ${usuario} já está em uso.`,
          'usuario',
        );
      }
      const codigo = gerarTokenAleatorio(24);
      const inicio = ctx.agora();
      const expiraEm = new Date(inicio.getTime() + CONVITE_DIAS * 24 * 60 * 60 * 1000);
      await ctx.usuarios.substituirConvite({
        nome,
        usuario,
        codigoHash: await hashToken(codigo),
        criadoPor: admin.id,
        criadoEm: inicio.toISOString(),
        expiraEm: expiraEm.toISOString(),
      });
      // O código aparece uma única vez nesta resposta; no banco fica só o hash.
      return { codigo, expiraEm: expiraEm.toISOString() };
    },

    async excluir(admin, id) {
      if (id === admin.id) {
        throw new ErroApi(
          400,
          CodigosErro.EXCLUIR_A_SI,
          'Você não pode excluir a sua própria conta.',
        );
      }
      const alvo = await ctx.usuarios.buscarPorId(id);
      if (!alvo) throw naoEncontrado('Usuário');
      if (alvo.papel === 'admin') {
        const admins = await ctx.usuarios.contarAdministradoras();
        if (admins <= 1) {
          throw new ErroApi(
            400,
            CodigosErro.ULTIMA_ADMINISTRADORA,
            'Não é possível excluir a última administradora do site.',
          );
        }
      }
      await ctx.usuarios.excluirComSessoes(id);
      return { ok: true, id };
    },

    async revogarSessoes(id) {
      const alvo = await ctx.usuarios.buscarPorId(id);
      if (!alvo) throw naoEncontrado('Usuário');
      await ctx.usuarios.excluirSessoesDoUsuario(id);
      return { ok: true, id };
    },
  };
}
